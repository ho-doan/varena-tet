export function SamSettings({ enabled, onChange }: { enabled: boolean; onChange?: (value: boolean) => void }) {
  return <label className="sam-option" title="Sảnh rồng, tứ quý heo, 10 lá cùng màu, 3 sám hoặc 5 đôi">
    <input type="checkbox" checked={enabled} disabled={!onChange}
      onChange={event => onChange?.(event.target.checked)} />
    Sâm Lốc · Tới trắng
  </label>;
}
