import { RULES_TEXT } from '../game/components/constants.ts';

export function Rules() {
  return (
    <>
      <div className="mb-5">
        <p className="m-0 text-(--ink-secondary)">Chủ bàn tự ngồi ghế 1. Người vào sau chạm ghế trống để ngồi. Bấm Sẵn sàng để được chia bài. Mỗi lượt có 15 giây.</p>
      </div>
      <div className="rules-grid">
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
