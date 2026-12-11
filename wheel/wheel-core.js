export const TAU = Math.PI * 2;
const greenItems = ['好嫂子','澳门茶餐厅','麦当劳','虾吃虾涮','必胜客','肉夹馍','大懒龙','疙瘩汤','达美乐','猪脚饭','村上一屋','麻辣烫','烤串','牛肉丸汤','驴肉火烧','芝士肋排'];
const goldItems = ['➕奶茶','小大董','尊贵蛋包饭'];
// Original menu order and reward categories. Physical ball motion now determines the result.
export const segments = (() => {
  const out = [], golds = [...goldItems];
  const interval = Math.ceil(greenItems.length / goldItems.length);
  let gi = 0;
  for (let i = 0; i < greenItems.length + goldItems.length; i++) {
    if (i % (interval + 1) === interval && golds.length) out.push({label:golds.shift(),tier:'gold',weight:1});
    else if (gi < greenItems.length) out.push({label:greenItems[gi++],tier:'green',weight:1});
    else if (golds.length) out.push({label:golds.shift(),tier:'gold',weight:1});
  }
  while(golds.length) out.push({label:golds.shift(),tier:'gold',weight:1});
  return out;
})();
export const slice = TAU / segments.length;
export const modulo = (n, d = TAU) => ((n % d) + d) % d;

export function makeWheelTexture(size = 2048) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), radius = size / 2;
  ctx.translate(radius, radius);
  segments.forEach((segment, index) => {
    const start = index * slice - Math.PI / 2, end = start + slice;
    const gold = segment.tier === 'gold';
    ctx.beginPath();
    ctx.arc(0, 0, radius, start, end);
    ctx.arc(0, 0, radius * (1.72 / 2.43), end, start, true);
    ctx.closePath();
    const gradient = ctx.createRadialGradient(0, 0, radius * .7, 0, 0, radius);
    gradient.addColorStop(0, gold ? '#6e4c25' : index % 2 ? '#123e3c' : '#28382e');
    gradient.addColorStop(1, gold ? '#c4934b' : index % 2 ? '#2c695e' : '#4a5f46');
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.save();
    ctx.rotate((index + .5) * slice);
    ctx.translate(0, -radius * (2.075 / 2.43));
    ctx.rotate(Math.PI);
    ctx.fillStyle = gold ? '#fff0c4' : '#e6ecd0';
    ctx.font = '600 ' + size * .035 + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = Array.from(segment.label.replace('➕', '+')), lines = [];
    for (let i = 0; i < chars.length; i += 2) lines.push(chars.slice(i, i + 2).join(''));
    lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * size * .038));
    ctx.restore();
  });
  return canvas;
}
