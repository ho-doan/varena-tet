interface PhomSettingsProps {
  fish: boolean;
  progressive: boolean;
  onFish?: (enabled: boolean) => void;
  onProgressive?: (enabled: boolean) => void;
}

export function PhomSettings({ fish, progressive, onFish, onProgressive }: PhomSettingsProps) {
  return (
    <div className="phom-options" role="group" aria-label="Luật Phỏm và Tá Lả">
      <strong>Phỏm / Tá Lả</strong>
      <label className="phom-fish-option" title="Cuối ván, ai giữ nhiều lá cùng hạng cá nhất từ 2 lá sẽ ăn (số lá − 1) cược mỗi nhà.">
        <input type="checkbox" checked={fish} disabled={!onFish}
          onChange={event => onFish?.(event.target.checked)} />
        Tính cá
      </label>
      <label title="Ăn cây đầu ×1, cây thứ hai ×2, cây thứ ba ×3 và đền ×4.">
        <input type="checkbox" checked={progressive} disabled={!onProgressive}
          onChange={event => onProgressive?.(event.target.checked)} />
        Ăn tăng dần
      </label>
    </div>
  );
}
