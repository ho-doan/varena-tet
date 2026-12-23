import { RULES_TEXT } from '../game/components/constants.ts';

export function Rules() {
  return (
    <>
      <div className="mb-5">
        <p className="m-0 text-(--ink-secondary)">Chủ bàn ngồi ghế 1 và tự sẵn sàng. Người vào sau chạm ghế trống rồi bấm Sẵn sàng để được chia bài. Mậu Binh có 45 giây để xếp bài. Các trò khác có 15 giây mỗi lượt.</p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-5">
        {RULES_TEXT.map(rule => (
          <article className="rule-card" key={rule.id}>
            <h3>{rule.title}</h3>
            <p>{rule.body}</p>
            <p className="mb-0 text-(--ink-muted)">{rule.extra}</p>
          </article>
        ))}
      </div>
    </>
  );
}
