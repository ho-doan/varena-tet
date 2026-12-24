import { useState } from 'react';
import { normalizeTienLenRules, type TienLenRules } from '../game/engines/tienlenRules';

const options = [
  ['allowInstantWin', 'Cho phép tới trắng', 'Tứ quý heo, sảnh rồng, 5 đôi thông hoặc 6 đôi.'],
  ['threeSpades', 'Tới 3 bích', 'Được giữ 3♠ khi mở ván. Về nhất bằng 3♠ lẻ ăn thêm 1 cược mỗi người.'],
  ['forbidLastPig', 'Cấm về heo', 'Phải đánh hết heo trước khi đánh lá hoặc bộ cuối.'],
  ['doublePigChop', 'Chặt đôi heo chồng', 'Đôi heo lớn đè đôi heo nhỏ ăn 2 cược như tứ quý.'],
  ['countKhap', 'Tính khạp', 'Sám tính 1, tứ quý tính 2. Nhiều nhất ăn chênh lệch. Bằng số khạp thì khạp lớn nhất ăn 1 cược.'],
  ['declarePigs', 'Thúi heo (tự khai)', 'Lật bài và trả tiền heo cho người áp chót. Nếu ván dừng khi có người về nhất, người nhất nhận tiền.'],
  ['catchPigs', 'Bắt thúi heo', 'Áp chót bắt người bét trong 5 giây. Nếu dừng ở hạng nhất thì người nhất bắt. Đoán đủ số theo màu hoặc chất thì ăn, sai đền giá heo đã đoán.'],
] as const;

interface Props {
  rules: TienLenRules;
  onClose: () => void;
  onSave?: (rules: TienLenRules) => void;
}

export function TienLenSettings({ rules, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(rules);
  const current = onSave ? draft : rules;
  return <section className="w-full min-w-0 text-left whitespace-normal text-(--ink-primary) scheme-dark" aria-label="Luật Tiến Lên">
    <fieldset disabled={!onSave} className="m-0 grid min-w-0 gap-x-6 border-0 p-0 min-[800px]:grid-cols-2 [&_small]:block [&_small]:text-xs [&_small]:text-(--ink-secondary)">
      <label className="form-label col-span-full my-2">Cách tính tiền
        <select className="form-select" value={current.payout}
          onChange={e => setDraft({ ...draft, payout: e.target.value as TienLenRules['payout'] })}>
          <option value="rank">Theo thứ hạng</option>
          <option value="winner">Nhất ăn tất · mỗi người trả 1 cược</option>
          <option value="cards">Tính lá · 1 lá = 1 điểm = 1 cược</option>
        </select>
      </label>
      {options.map(([key, title, hint]) => (
        <label className="flex cursor-pointer items-start gap-2.5 border-0 border-b border-solid border-(--border-subtle) py-2 text-sm" key={key}>
          <input className="mx-0 my-0.5 size-4.5 shrink-0 accent-(--brass)" type="checkbox" checked={current[key]} aria-label={title}
            onChange={e => setDraft({ ...draft, [key]: e.target.checked })} />
          <span title={hint}><strong>{title}</strong>{current[key] && <small>{hint}</small>}</span>
        </label>
      ))}
      <label className="form-label col-span-full my-2">Giá heo thúi
        <select className="form-select" value={current.pigScoring}
          onChange={e => setDraft({ ...draft, pigScoring: e.target.value === 'suit' ? 'suit' : 'color' })}>
          <option value="color">Theo màu · đen 1, đỏ 2 cược</option>
          <option value="suit">Theo chất · ♠ 1, ♣ 2, ♦ 3, ♥ 4 cược</option>
        </select>
      </label>
      <small className="col-span-full">{!current.declarePigs && !current.catchPigs
        ? 'Tự tính thúi heo cho người áp chót ở bàn theo hạng, cho người nhất ở bàn nhất ăn tất hoặc tính lá.'
        : 'Kiểm tra trước khi lật bài. Heo chưa khai và không bị bắt sẽ không bị phạt.'}</small>
    </fieldset>
    <div className="mt-2 flex flex-wrap justify-end gap-2">
      {onSave && <button type="button" className="btn-ghost btn-sm" onClick={() => setDraft(normalizeTienLenRules())}>Mặc định</button>}
      {!onSave && <button type="button" className="btn-ghost btn-sm" onClick={onClose}>Xong</button>}
      {onSave && <button type="button" className="btn-gold btn-sm" onClick={() => {
        onSave(draft);
        onClose();
      }}>Lưu luật</button>}
    </div>
  </section>;
}
