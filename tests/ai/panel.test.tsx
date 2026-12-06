// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AiPanel } from '../../src/ai/AiPanel';
import { BYOK_STORAGE_KEY } from '../../src/ai/storage';
import { summaryFixture } from './fixture';

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

it('opening, editing and saving do not call an API, and titles start unchecked', () => {
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  render(<AiPanel summary={summaryFixture()} locale="en" onApply={vi.fn()} onClose={vi.fn()} />);
  const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
  expect(boxes.every(box => !box.checked)).toBe(true);
  fireEvent.change(screen.getByLabelText('Model ID'), { target: { value: 'text-test' } });
  fireEvent.change(screen.getByLabelText('Your API key'), { target: { value: 'synthetic-key' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save key on this device' }));
  expect(fetcher).not.toHaveBeenCalled();
  expect(localStorage.getItem(BYOK_STORAGE_KEY)).toContain('synthetic-key');
  fireEvent.change(screen.getByLabelText('API provider'), { target: { value: 'custom' } });
  expect((screen.getByLabelText('Your API key') as HTMLInputElement).value).toBe('');
  expect(fetcher).not.toHaveBeenCalled();
});

it('forgets a saved key after another tab removes it', () => {
  render(<AiPanel summary={summaryFixture()} locale="en" onApply={vi.fn()} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Your API key'), { target: { value: 'synthetic-key' } });
  fireEvent(window, new StorageEvent('storage', { key: BYOK_STORAGE_KEY, newValue: null }));
  expect((screen.getByLabelText('Your API key') as HTMLInputElement).value).toBe('');
});
