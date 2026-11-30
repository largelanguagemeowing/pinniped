// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { selectFile } from '../../src/app/utils/dom';

/** Stands in for the OS dialog: runs `answer` with the input once `click()` opens it. */
const openDialogWith = (answer: (input: HTMLInputElement) => void) => {
  const seen: HTMLInputElement[] = [];
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function click(
    this: HTMLInputElement
  ) {
    seen.push(this);
    setTimeout(() => answer(this));
  });
  return seen;
};

const choose = (input: HTMLInputElement, files: File[]) => {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change'));
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('keeps the input in the document while the dialog is open', async () => {
  let attached = false;
  openDialogWith((input) => {
    attached = input.isConnected;
    choose(input, [new File(['a'], 'a.txt')]);
  });
  await selectFile('*');
  // iOS Safari drops the change event of an input that is garbage collected during the dialog
  expect(attached).toBe(true);
});

it('removes the input once a file is chosen', async () => {
  openDialogWith((input) => choose(input, [new File(['a'], 'a.txt')]));
  const file = await selectFile('*');
  expect(file?.name).toBe('a.txt');
  expect(document.querySelector('input')).toBeNull();
});

it('resolves with nothing and cleans up when the dialog is dismissed', async () => {
  openDialogWith((input) => input.dispatchEvent(new Event('cancel')));
  await expect(selectFile('*')).resolves.toBeUndefined();
  expect(document.querySelector('input')).toBeNull();
});

it('returns every file of a multiple selection', async () => {
  openDialogWith((input) => choose(input, [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')]));
  const files = await selectFile('*', true);
  expect(files.map((f) => f.name)).toEqual(['a.txt', 'b.txt']);
});

it.each(['*', '*/*'])('puts no restriction on the dialog for %s', async (accept) => {
  const seen = openDialogWith((input) => choose(input, [new File(['a'], 'a.txt')]));
  await selectFile(accept);
  expect(seen[0].hasAttribute('accept')).toBe(false);
});

it('passes a real accept list on', async () => {
  const seen = openDialogWith((input) => choose(input, [new File(['a'], 'a.png')]));
  await selectFile('image/*');
  expect(seen[0].accept).toBe('image/*');
});
