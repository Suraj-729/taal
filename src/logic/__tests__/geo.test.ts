import { fitView, metresBetween, projector } from '../geo';

const cuttack = { lat: 20.4625, lng: 85.883 };

it('measures known distances', () => {
  expect(metresBetween({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111_195, 0);
  expect(metresBetween(cuttack, cuttack)).toBe(0);
  // Cuttack to Bhubaneswar railway stations, about 21 km apart in a straight line.
  const km = metresBetween({ lat: 20.4686, lng: 85.8923 }, { lat: 20.2656, lng: 85.8434 }) / 1000;
  expect(km).toBeGreaterThan(22);
  expect(km).toBeLessThan(24);
});

it('fits every point inside the box and centres them', () => {
  const route = [cuttack, { lat: 20.47, lng: 85.89 }, { lat: 20.458, lng: 85.9 }];
  const view = fitView(route, 360, 300, 40)!;
  const place = projector(view, 360, 300);
  const spots = route.map(place);
  for (const { x, y } of spots) {
    expect(x).toBeGreaterThanOrEqual(39.99);
    expect(x).toBeLessThanOrEqual(320.01);
    expect(y).toBeGreaterThanOrEqual(39.99);
    expect(y).toBeLessThanOrEqual(260.01);
  }
  const xs = spots.map((s) => s.x);
  expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(180, 5);
});

it('puts north at the top', () => {
  const place = projector({ center: cuttack, zoom: 15 }, 100, 100);
  expect(place({ ...cuttack, lat: cuttack.lat + 0.001 }).y).toBeLessThan(50);
  expect(place({ ...cuttack, lng: cuttack.lng + 0.001 }).x).toBeGreaterThan(50);
});

it('does not zoom in without end on a single point, and has no view of nothing', () => {
  expect(fitView([cuttack], 300, 300, 20)!.zoom).toBe(17);
  expect(fitView([], 300, 300, 20)).toBeNull();
});
