/**
 * The blob, drawn in one shader so its body, layers and face always move together.
 *
 * Units: the canvas is 2 tall with the ground at y = 0. Its layers are a real chart: each goal
 * owns an equal share of the body, filled as far as that goal has got.
 */
export const BLOB_GOALS = 2;

export const BLOB_SHADER = `
uniform float2 size;
uniform float time;      // runs faster as energy rises
uniform float energy;    // 0 asleep, 1 every goal done
uniform float pulse;     // 0 to 1, one hit per beat
uniform float poke;      // squash from a tap, can go negative on the rebound
uniform float burst;     // 0 to 1, once a day
uniform float eyes;      // 0 closed, 1 open
uniform float joy;       // 0 to 1
uniform float2 look;     // where the eyes point, each -1 to 1
uniform float fill[${BLOB_GOALS}];
uniform float3 tint[${BLOB_GOALS}];

const float3 STONE = float3(0.784, 0.773, 0.737);
const float3 INK = float3(0.055, 0.059, 0.071);
const float3 LIGHT = float3(0.957, 0.945, 0.918);
const int GOALS = ${BLOB_GOALS};
const int DROPS = 11;

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float box(float2 p, float2 halfSize) {
  float r = min(halfSize.x, halfSize.y);
  float2 q = abs(p) - halfSize + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

/** An upward curve with round ends, like a closed, smiling eye. */
float arc(float2 p, float radius, float thickness) {
  float a = clamp(atan(p.x, p.y), -1.15, 1.15);
  return length(p - radius * float2(sin(a), cos(a))) - thickness;
}

float wobble(float a) {
  return 0.50 * sin(a * 2.0 + time * 0.9)
       + 0.32 * sin(a * 3.0 - time * 1.3 + 1.7)
       + 0.18 * sin(a * 5.0 + time * 0.7 + 4.1);
}

float3 paint(float3 under, float3 over, float d, float px) {
  return mix(under, over, 1.0 - smoothstep(-px, px, d));
}

half4 main(float2 xy) {
  float unit = size.y * 0.5;
  float px = 0.75 / unit;
  float2 p = float2(xy.x - size.x * 0.5, size.y - xy.y) / unit;

  // Body: a puddle at rest, a tall gumdrop when full.
  float shrink = 1.0 - 0.5 * smoothstep(0.0, 0.10, burst) * (1.0 - smoothstep(0.45, 0.95, burst));
  float squash = 0.16 * poke;
  float rx = mix(0.98, 0.76, energy) * (1.0 + squash - 0.02 * pulse) * shrink;
  float ry = mix(0.25, 0.80, energy) * (1.0 - squash + 0.07 * pulse * energy) * shrink;
  float cy = 0.10 + ry * 0.84;

  float2 q = (p - float2(0.0, cy)) / float2(rx, ry);
  q.y *= q.y < 0.0 ? 1.19 : 1.0;                       // flatter where it sits
  float r = pow(pow(abs(q.x), 2.5) + pow(abs(q.y), 2.5), 0.4);
  float edge = 1.0 + mix(0.025, 0.055, energy) * wobble(atan(q.y, q.x));
  // Divide by the slope so edges stay equally crisp on a wide puddle and a tall drop.
  float body = (r - edge) * r / max(length(q / float2(rx, ry)), 0.001);

  // Layers, stacked from the bottom, with a wave on each surface.
  float bottom = cy - ry / 1.19;
  float level = (p.y - bottom) / (ry * 2.0);
  float soft = px / ry;
  float3 color = STONE;
  float top = 0.0;
  for (int i = 0; i < GOALS; i++) top += fill[i] / float(GOALS);
  for (int i = GOALS - 1; i >= 0; i--) {
    float wave = 0.016 * sin(p.x * 6.0 + time * 1.6 + float(i) * 2.0)
               + 0.009 * sin(p.x * 11.0 - time * 2.1);
    float surface = top * 1.04 + wave * smoothstep(0.0, 0.03, top);
    color = mix(color, tint[i], (1.0 - smoothstep(-soft, soft, level - surface)) * step(0.001, fill[i]));
    top -= fill[i] / float(GOALS);
  }

  // Drops thrown up by the burst, falling back into the body.
  float shape = body;
  if (burst > 0.0 && burst < 1.0) {
    float size0 = 0.115 * smoothstep(0.0, 0.08, burst) * (1.0 - smoothstep(0.72, 1.0, burst));
    for (int i = 0; i < DROPS; i++) {
      float n = float(i);
      float a = 3.14159 * (n + 0.5) / float(DROPS);
      float speed = 1.55 + 0.45 * sin(n * 2.4);
      float2 at = float2(cos(a) * speed * 0.72, sin(a) * speed) * burst * 1.25;
      at.y += cy - 1.75 * burst * burst;
      float drop = length(p - at) - size0 * (0.75 + 0.35 * sin(n * 5.1));
      if (drop < shape) {
        // The shader language only allows a loop counter as an index.
        for (int j = 0; j < GOALS; j++) {
          if (int(mod(n, float(GOALS))) == j) color = tint[j];
        }
      }
      shape = smin(shape, drop, 0.10);
    }
  }

  // Face. It rides on the body, so it squashes and hops with it.
  float2 f = float2(look.x * 0.07, cy + ry * mix(0.10, 0.26, energy) + look.y * 0.04);
  float calm = 1.0 - joy;
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? -1.0 : 1.0;
    float2 e = p - f - float2(side * mix(0.17, 0.20, energy), 0.0);
    float lid = box(e, float2(mix(0.075, 0.048, eyes), mix(0.014, 0.098, eyes)));
    float smileEye = arc(e + float2(0.0, 0.045), 0.078, 0.019);
    color = paint(color, INK, mix(lid, smileEye, joy), px);
    float glint = length(e - float2(0.012 + look.x * 0.012, 0.042)) - 0.017 * eyes * calm;
    color = paint(color, LIGHT, glint, px * step(0.01, eyes * calm));
  }
  float2 m = p - f + float2(0.0, mix(0.075, 0.155, energy));
  float w = mix(0.030, 0.085, energy);
  float bend = mix(0.0, 0.040, energy);
  float2 lip = float2(max(abs(m.x) - w, 0.0), m.y - bend * (min(m.x * m.x / (w * w), 1.0) - 0.5));
  float smile = length(lip) - 0.015;
  float laugh = max(length(m - float2(0.0, 0.015)) - 0.095, m.y - 0.015);
  color = paint(color, INK, mix(smile, laugh, joy), px);

  float alpha = 1.0 - smoothstep(-px, px, shape);
  return half4(half3(color * alpha), half(alpha));
}
`;
