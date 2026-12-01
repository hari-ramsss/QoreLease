interface QoreLeaseLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function QoreLeaseLogo({
  size = 32,
  showWordmark = true,
}: QoreLeaseLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img
        src="/qorelease-logo.png"
        alt="QoreLease logo"
        width={size}
        height={size}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-base font-semibold tracking-tight text-foreground">
            QoreLease
          </span>
          <span className="font-mono text-[10px] font-medium tracking-wider text-muted-foreground">
            CROSS-VM
          </span>
        </span>
      )}
    </span>
  );
}
