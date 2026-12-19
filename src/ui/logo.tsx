/** The mark: a house roof over a till receipt, its total line in hazel. Works down to 16 px. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg class="logo-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#1F4733" />
      <path d="M6.5 14.5 16 6.5l9.5 8" fill="none" stroke="#F5F7F5" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M10 13.5h12v12.5l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" fill="#F5F7F5" />
      <path d="M12.6 17.2h6.8" stroke="#9DB4A6" stroke-width="1.6" stroke-linecap="round" />
      <path d="M12.6 21h6.8" stroke="#B07A45" stroke-width="2" stroke-linecap="round" />
    </svg>
  );
}
