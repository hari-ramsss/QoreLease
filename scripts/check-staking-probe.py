#!/usr/bin/env python3
"""Check the local probe package and read public Diana staking evidence."""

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
HEIGHT_HEADER = "x-cosmos-block-height"
PROBE_HASH = "4b0125a5b04a93295ebf6f8f15b4cf866a5c45506425d3eee3251245c6df0509"


def check_package():
    artifacts = Path(__file__).resolve().parents[1] / "artifacts"
    wasm = (artifacts / "contracts/qorelease_staking_probe.wasm").read_bytes()
    checksum = (artifacts / "contracts/checksums.txt").read_text().split()[0]
    proposals = artifacts / "proposals"
    proposal = json.loads((proposals / "proposal-a-store-probe.json").read_text(encoding="utf-8-sig"))
    (payload,) = [message["wasm_byte_code"] for message in proposal["messages"]
                  if message["@type"] == "/cosmwasm.wasm.v1.MsgStoreCode"]
    encoded = (proposals / "proposal-a-code.b64").read_text(encoding="utf-8-sig").strip()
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


def staking_rows(rest, path, field, height):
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
    block = read_json(rest, f"{BLOCKS}/latest")
    latest = (block.get("sdk_block") or block["block"])["header"]
    if latest["chain_id"] != CHAIN:
        raise ValueError(f"expected {CHAIN}, got {latest['chain_id']}")
    height = latest["height"]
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
        checksum = code["data_hash"]
        if checksum.lower() != PROBE_HASH and checksum != base64.b64encode(bytes.fromhex(PROBE_HASH)).decode():
            raise ValueError("deployed code does not match the accepted probe checksum")
        if read_json(rest, query_path, height)["data"] != probe:
            raise ValueError("stored probe result differs at its reported observation height")
        evidence.update(probe_contract=contract, code_id=code_id, probe_result=probe)

    delegated = staking_rows(rest, f"{STAKING}/delegations/{provider}", "delegation_responses", height)
    unbonding = staking_rows(rest, f"{STAKING}/delegators/{provider}/unbonding_delegations",
                             "unbonding_responses", height)
    evidence.update(reference_height=height, delegations=delegated, unbonding=unbonding,
                    status="reference_only")
    if contract:
        evidence.update(comparison(probe, delegated, unbonding))
    return evidence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--provider", help="public qor1 address for a staking snapshot")
    parser.add_argument("--probe-contract", help="deployed probe qor1 address with a stored result")
    parser.add_argument("--rest", default=REST, help="Diana REST gateway")
    args = parser.parse_args()
    if args.probe_contract and not args.provider:
        parser.error("--probe-contract requires --provider")
    for address in (args.provider, args.probe_contract):
        if address is not None and not re.fullmatch(r"qor1[a-z0-9]+", address):
            parser.error("expected a public qor1 address")

    try:
        evidence = check_package()
        if args.provider:
            evidence.update(chain_evidence(args.rest.rstrip("/"), args.provider, args.probe_contract))
    except (OSError, EOFError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"Probe check failed: {error}\n")
    print(json.dumps(evidence, indent=2))
    return int(evidence.get("status") == "mismatch")


if __name__ == "__main__":
    raise SystemExit(main())
