import { RULES_TEXT } from '../game/components/constants.ts';

export function Rules() {
  return (
    <>
      <div className="mb-5">
        <h1 className="m-0 mb-1.5 text-3xl [font-family:var(--font-display)]">Luật chơi {RULES_TEXT.length} game bài 52 lá</h1>
        <p className="m-0 text-(--ink-secondary)">Tóm tắt nhanh luật cơ bản để nhập cuộc ngay trên mọi bàn chơi.</p>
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
