import * as T from "three";
import { expect, it } from "vitest";
import { buildCollider, buildContact } from "./collider";

it("matches exhaustive weapon surface distance queries along a moving grip", () => {
  const grip = new T.Mesh(new T.TorusGeometry(0.23, 0.052, 8, 24));
  const contact = buildCollider(grip, grip);
  const position = grip.geometry.attributes.position;
  const index = grip.geometry.index!;
  const triangle = new T.Triangle();
  const p = new T.Vector3(),
    hit = new T.Vector3(),
    answer = new T.Vector3();
  for (let i = 0; i < 80; i++) {
    p.set(
      Math.cos(i * 0.3) * 0.28,
      Math.sin(i * 0.38) * 0.19,
      Math.sin(i * 0.08) * 0.1,
    );
    let shortest = Infinity;
    for (let j = 0; j < index.count; j += 3) {
      triangle.a.fromBufferAttribute(position, index.getX(j));
      triangle.b.fromBufferAttribute(position, index.getX(j + 1));
      triangle.c.fromBufferAttribute(position, index.getX(j + 2));
      shortest = Math.min(
        shortest,
        p.distanceTo(triangle.closestPointToPoint(p, hit)),
      );
    }
    expect(contact.overlaps(p, shortest * 1.01)).toBe(true);
    expect(contact.overlaps(p, shortest * 0.99)).toBe(false);
    expect(contact.closest(p, 1, answer)).toBeCloseTo(shortest, 8);
    expect(p.distanceTo(answer)).toBeCloseTo(shortest, 8);
    expect(contact.closest(p, shortest * 0.99)).toBe(Infinity);
  }
});

it("tests hand clearance against a moving magazine and ignores hidden parts", () => {
  const frame = new T.Group();
  const mag = new T.Mesh(new T.BoxGeometry(1, 1, 1));
  frame.add(mag);
  const contact = buildContact(frame, frame, [
    { object: mag, position: mag.position.clone(), quaternion: mag.quaternion.clone() },
  ]);
  const p = new T.Vector3(0.52, 0, 0);
  expect(contact.overlaps(p, 0.03)).toBe(true);
  expect(contact.body.overlaps(p, 0.03)).toBe(false);
  mag.position.y = -2;
  contact.update();
  expect(contact.overlaps(p, 0.03)).toBe(false);
  p.y = -2;
  expect(contact.overlaps(p, 0.03)).toBe(true);
  mag.visible = false;
  contact.update();
  expect(contact.overlaps(p, 0.03)).toBe(false);
});
