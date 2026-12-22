import { useRef, useState } from 'react';
import { normalizeTienLenRules, type TienLenRules } from '../game/engines/tienlenRules';

const options = [
  ['allowInstantWin', 'Cho phép tới trắng', 'Tứ quý heo, sảnh rồng, 5 đôi thông hoặc 6 đôi.'],
  ['threeSpades', 'Tới 3 bích', 'Được giữ 3♠ khi mở ván. Về nhất bằng 3♠ lẻ ăn thêm 1 cược mỗi người.'],
  ['doublePigChop', 'Chặt đôi heo chồng', 'Đôi heo lớn đè đôi heo nhỏ ăn 2 cược như tứ quý.'],
  ['countKhap', 'Tính khạp', 'Sám tính 1, tứ quý tính 2. Người nhiều nhất ăn chênh lệch từng nhà, 1 cược mỗi khạp.'],
  ['declarePigs', 'Thúi heo (tự khai)', 'Khai heo còn trên tay và trả tiền cho người nhất.'],
  ['catchPigs', 'Bắt thúi heo', 'Bắt đúng ăn tiền heo chưa khai. Bắt sai đền người bị bắt 1 cược.'],
] as const;

interface Props {
  rules: TienLenRules;
  onSave?: (rules: TienLenRules) => void;
}

export function TienLenSettings({ rules, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(rules);
  const current = onSave ? draft : rules;
  return <>
    <button type="button" className="btn-ghost btn-sm" aria-haspopup="dialog" onClick={() => {
      setDraft(rules);
      dialog.current?.showModal();
    }}>{onSave ? 'Cài đặt Tiến Lên' : 'Xem luật Tiến Lên'}</button>
    <dialog ref={dialog} className="modal-panel tl-settings" aria-labelledby="tl-settings-title">
      <h2 id="tl-settings-title">Luật Tiến Lên</h2>
      <p className="panel-sub">4 đôi thông được chặt ngoài lượt. Người thắng mở ván sau. Cóng ×3, đền hai nhà cóng ×5.</p>
      <fieldset disabled={!onSave}>
        <label className="form-label">Cách tính tiền
          <select className="form-select" value={current.payout}
            onChange={e => setDraft({ ...draft, payout: e.target.value as TienLenRules['payout'] })}>
            <option value="rank">Theo thứ hạng</option>
            <option value="winner">Nhất ăn tất · mỗi người trả 1 cược</option>
            <option value="cards">Tính lá · 1 lá = 1 điểm = 1 cược</option>
          </select>
        </label>
        {options.map(([key, title, hint]) => (
          <label className="tl-option" key={key}>
            <input type="checkbox" checked={current[key]} aria-label={title}
              onChange={e => setDraft({ ...draft, [key]: e.target.checked })} />
            <span><strong>{title}</strong><small>{hint}</small></span>
          </label>
        ))}
        <label className="form-label">Giá heo thúi
          <select className="form-select" value={current.pigScoring}
            onChange={e => setDraft({ ...draft, pigScoring: e.target.value === 'suit' ? 'suit' : 'color' })}>
            <option value="color">Theo màu · đen 1, đỏ 2 cược</option>
            <option value="suit">Theo chất · ♠ 1, ♣ 2, ♦ 3, ♥ 4 cược</option>
          </select>
        </label>
        <small>{!current.declarePigs && !current.catchPigs
          ? 'Game tự tính thúi heo khi tắt cả tự khai và bắt.'
          : 'Kiểm tra trước khi lật bài. Heo chưa khai và không bị bắt sẽ không bị phạt.'}</small>
      </fieldset>
      <div className="modal-actions">
        {onSave && <button type="button" className="btn-ghost btn-sm" onClick={() => setDraft(normalizeTienLenRules())}>Mặc định</button>}
        <button type="button" className="btn-ghost btn-sm" onClick={() => dialog.current?.close()}>{onSave ? 'Hủy' : 'Đóng'}</button>
        {onSave && <button type="button" className="btn-gold btn-sm" onClick={() => {
          onSave(draft);
          dialog.current?.close();
        }}>Lưu luật</button>}
      </div>
    </dialog>
  </>;
}
