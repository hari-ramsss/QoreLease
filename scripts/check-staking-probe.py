#!/usr/bin/env python3
"""Verify the probe package, Diana upload proposal, and staking evidence."""

import argparse
import base64
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen


CHAIN = "qorechain-diana"
REST = "https://api-testnet.qore.host"
BLOCKS = "/cosmos/base/tendermint/v1beta1/blocks"
STAKING = "/cosmos/staking/v1beta1"
WASM = "/cosmwasm/wasm/v1"
GOV = "/cosmos/gov/v1/proposals"
HEIGHT_HEADER = "x-cosmos-block-height"
PROBE_HASH = "4b0125a5b04a93295ebf6f8f15b4cf866a5c45506425d3eee3251245c6df0509"
ARTIFACTS = Path(__file__).resolve().parents[1] / "artifacts"


def local_proposal():
    path = ARTIFACTS / "proposals/proposal-a-store-probe.json"
    return json.loads(path.read_text(encoding="utf-8-sig"))


def check_package():
    wasm = (ARTIFACTS / "contracts/qorelease_staking_probe.wasm").read_bytes()
    checksum = (ARTIFACTS / "contracts/checksums.txt").read_text().split()[0]
    proposal = local_proposal()
    (payload,) = [message["wasm_byte_code"] for message in proposal["messages"]
                  if message["@type"] == "/cosmwasm.wasm.v1.MsgStoreCode"]
    encoded = (ARTIFACTS / "proposals/proposal-a-code.b64").read_text(encoding="utf-8-sig").strip()
    if checksum != PROBE_HASH or hashlib.sha256(wasm).hexdigest() != PROBE_HASH:
        raise ValueError("Wasm does not match the accepted probe checksum")
    if payload != encoded or gzip.decompress(base64.b64decode(payload, validate=True)) != wasm:
        raise ValueError("Proposal A does not contain the accepted probe Wasm")
    return {"probe_sha256": PROBE_HASH, "proposal_payload_matches": True}


def read_json(rest, path, height=None):
    headers = {"Accept": "application/json", "User-Agent": "QoreLease-Staking-Probe/1.0"}
    if height is not None:
        headers[HEIGHT_HEADER] = height
    with urlopen(Request(rest + path, headers=headers), timeout=15) as response:
        observed = response.headers.get(HEIGHT_HEADER) or response.headers.get("Grpc-Metadata-" + HEIGHT_HEADER)
        if height is not None and observed != height:
            raise ValueError(f"{path}: requested height {height}, gateway reported {observed!r}")
        return json.load(response)


def read_rows(rest, path, field, height):
    rows, seen = [], set()
    key = None
    while True:
        page_path = path + ("?" + urlencode({"pagination.key": key}) if key else "")
        page = read_json(rest, page_path, height)
        rows.extend(page[field])
        key = (page.get("pagination") or {}).get("next_key")
        if not key:
            return rows
        if key in seen:
            raise ValueError(f"{path}: repeated pagination key")
        seen.add(key)


def diana_header(rest):
    block = read_json(rest, f"{BLOCKS}/latest")
    header = (block.get("sdk_block") or block["block"])["header"]
    if header["chain_id"] != CHAIN:
        raise ValueError(f"expected {CHAIN}, got {header['chain_id']}")
    return header


def matches_probe_hash(checksum):
    return checksum.lower() == PROBE_HASH or checksum == base64.b64encode(bytes.fromhex(PROBE_HASH)).decode()


def proposal_evidence(rest, proposal_id):
    header = diana_header(rest)
    height = header["height"]
    proposal = read_json(rest, f"{GOV}/{proposal_id}", height)["proposal"]
    expected = local_proposal()
    if proposal["id"] != proposal_id or proposal["title"] != expected["title"] or proposal["messages"] != expected["messages"]:
        raise ValueError(f"proposal {proposal_id} does not match the reviewed Proposal A payload")

    evidence = {
        "chain_id": CHAIN,
        "reference_height": height,
        "proposal_id": proposal_id,
        "proposal_status": proposal["status"],
        "voting_end_time": proposal["voting_end_time"],
        "failed_reason": proposal.get("failed_reason"),
        "final_tally": proposal["final_tally_result"],
    }
    if proposal["status"] != "PROPOSAL_STATUS_PASSED":
        return evidence

    store_message = next(message for message in expected["messages"]
                         if message["@type"] == "/cosmwasm.wasm.v1.MsgStoreCode")
    candidates = [code for code in read_rows(rest, f"{WASM}/code", "code_infos", height)
                  if code["creator"] == store_message["sender"] and matches_probe_hash(code["data_hash"])]
    if len(candidates) != 1:
        ids = [code["code_id"] for code in candidates]
        raise ValueError(f"expected one governance-stored code ID for the probe, found {ids}; check the store-code event")
    code_id = str(candidates[0]["code_id"])
    if not re.fullmatch(r"[1-9][0-9]*", code_id):
        raise ValueError(f"invalid probe code ID: {code_id!r}")
    stored = read_json(rest, f"{WASM}/code/{code_id}", height)
    wasm = base64.b64decode(stored["data"], validate=True)
    if not matches_probe_hash(stored["code_info"]["data_hash"]) or hashlib.sha256(wasm).hexdigest() != PROBE_HASH:
        raise ValueError(f"stored Wasm for code {code_id} does not match the accepted probe")
    evidence.update(code_id=code_id, stored_wasm_sha256=PROBE_HASH)
    return evidence


def amount(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]+", value):
        raise ValueError(f"invalid staking amount: {value!r}")
    return int(value)


def comparison(probe, delegated, unbonding):
    native_rows = Counter((row["delegation"]["validator_address"], row["balance"]["denom"],
                           amount(row["balance"]["amount"])) for row in delegated)
    probe_rows = Counter((row["validator"], row["denom"], amount(row["amount"]))
                         for row in probe["delegations"])
    total = sum(units * count for (_, denom, units), count in probe_rows.items() if denom == "uqor")
    matches = native_rows == probe_rows and amount(probe["total_uqor"]) == total
    pending = sum(amount(entry["balance"]) for row in unbonding for entry in row["entries"])
    return {
        "status": "matches_delegations" if matches else "mismatch",
        "unbonding_uqor": str(pending),
        "unbonding_excluded_in_this_sample": matches and pending > 0,
    }


def chain_evidence(rest, provider, contract):
    height = diana_header(rest)["height"]
    evidence = {"chain_id": CHAIN, "rest_url": rest, "provider": provider}
    if contract:
        query = quote(base64.b64encode(b'{"last_result":{}}').decode(), safe="")
        query_path = f"{WASM}/contract/{contract}/smart/{query}"
        probe = read_json(rest, query_path, height)["data"]
        if probe["provider"] != provider:
            raise ValueError(f"last result is for {probe['provider']}, expected {provider}")
        observed = probe["observed_at_height"]
        if type(observed) is not int or observed <= 0 or observed > int(height):
            raise ValueError(f"invalid probe observation height: {observed!r}")
        height = str(observed)
        info = read_json(rest, f"{WASM}/contract/{contract}", height)["contract_info"]
        code_id = str(info["code_id"])
        if not re.fullmatch(r"[1-9][0-9]*", code_id):
            raise ValueError(f"invalid probe code ID: {code_id!r}")
        code = read_json(rest, f"{WASM}/code/{code_id}", height)["code_info"]
        if not matches_probe_hash(code["data_hash"]):
            raise ValueError("deployed code does not match the accepted probe checksum")
        if read_json(rest, query_path, height)["data"] != probe:
            raise ValueError("stored probe result differs at its reported observation height")
        evidence.update(probe_contract=contract, code_id=code_id, probe_result=probe)

    delegated = read_rows(rest, f"{STAKING}/delegations/{provider}", "delegation_responses", height)
    unbonding = read_rows(rest, f"{STAKING}/delegators/{provider}/unbonding_delegations",
                          "unbonding_responses", height)
    evidence.update(reference_height=height, delegations=delegated, unbonding=unbonding,
                    status="reference_only")
    if contract:
        evidence.update(comparison(probe, delegated, unbonding))
    return evidence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--provider", help="public qor1 address for a staking snapshot")
    mode.add_argument("--proposal-id", help="Diana upload proposal ID to verify")
    parser.add_argument("--probe-contract", help="deployed probe qor1 address with a stored result")
    parser.add_argument("--rest", default=REST, help="Diana REST gateway")
    args = parser.parse_args()
    if args.probe_contract and not args.provider:
        parser.error("--probe-contract requires --provider")
    if args.proposal_id and not re.fullmatch(r"[1-9][0-9]*", args.proposal_id):
        parser.error("expected a positive proposal ID")
    for address in (args.provider, args.probe_contract):
        if address is not None and not re.fullmatch(r"qor1[a-z0-9]+", address):
            parser.error("expected a public qor1 address")

    try:
        evidence = check_package()
        if args.provider:
            evidence.update(chain_evidence(args.rest.rstrip("/"), args.provider, args.probe_contract))
        if args.proposal_id:
            evidence.update(proposal_evidence(args.rest.rstrip("/"), args.proposal_id))
    except (OSError, EOFError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"Probe check failed: {error}\n")
    print(json.dumps(evidence, indent=2))
    return int(evidence.get("status") == "mismatch")


if __name__ == "__main__":
    raise SystemExit(main())
