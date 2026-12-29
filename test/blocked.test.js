import test from 'node:test';
import assert from 'node:assert/strict';
import { looksBlocked } from '../src/blocked.js';

test('flags HTTP errors, challenge titles and short interstitial pages', () => {
  assert.ok(looksBlocked({ status: 503, title: 'Shop', text: 'x' }));
  assert.ok(looksBlocked({ status: 200, title: 'Just a moment...', text: '' }));
  assert.ok(looksBlocked({
    status: 200,
    title: 'Amazon.com.mx',
    text: 'Haz clic en el botón de abajo para continuar comprando\nContinuar a Compras',
  }));
});

test('does not flag normal pages, even long ones that mention a captcha', () => {
  assert.ok(!looksBlocked({ status: 200, title: 'Example', text: 'Hello' }));
  assert.ok(!looksBlocked({ status: 200, title: 'Article', text: 'captcha '.repeat(400) }));
});
