interface SavedProperty {
  target: object;
  key: PropertyKey;
  descriptor: PropertyDescriptor | undefined;
}

const saved: SavedProperty[] = [];

/** Override a property for one test. Undo with restoreProperties(). */
export function overrideProperty(target: object, key: PropertyKey, descriptor: PropertyDescriptor): void {
  saved.push({ target, key, descriptor: Object.getOwnPropertyDescriptor(target, key) });
  Object.defineProperty(target, key, { configurable: true, ...descriptor });
}

/** Put back every overridden property, newest first. Deletes ones that did not exist before. */
export function restoreProperties(): void {
  for (let entry = saved.pop(); entry; entry = saved.pop()) {
    if (entry.descriptor) Object.defineProperty(entry.target, entry.key, entry.descriptor);
    else Reflect.deleteProperty(entry.target, entry.key);
  }
}
