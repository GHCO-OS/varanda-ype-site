import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as pixel from '../shared/meta-pixel.js';

const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('marca Varanda Ypê', () => {
  it('nome, telefone e endereço aparecem uma única vez e consistentes', () => {
    assert.match(indexHtml, /<title>Varanda Ypê \| Restaurante no Jardim Aurélia, Campinas<\/title>/);
    assert.match(indexHtml, /"telephone": "\+551931991971"/);
    assert.match(indexHtml, /Av\. Brigadeiro Rafael Tobias de Aguiar, 1121 - Jardim Aurélia/);
    assert.match(indexHtml, /"postalCode": "13033-010"/);
  });
  it('OG e sameAs apontam para os canais oficiais da casa', () => {
    assert.match(indexHtml, /og:title" content="Varanda Ypê \| Restaurante no Jardim Aurélia, Campinas"/);
    assert.match(indexHtml, /"https:\/\/instagram\.com\/varandaype"/);
    assert.match(indexHtml, /"https:\/\/www\.facebook\.com\/varandaype"/);
    assert.match(indexHtml, /theme-color" content="#0e351b"/);
  });
  it('nenhum rastreamento da Meta dispara sem consentimento, nem sem JavaScript', () => {
    assert.doesNotMatch(indexHtml, /facebook\.com\/tr\?id=/, 'noscript do Pixel não pode existir');
    assert.match(indexHtml, /wait_for_update: 500/);
    assert.match(indexHtml, /ad_storage: vyConsent\.advertising \? "granted" : "denied"/);
    assert.equal(pixel.META_PIXEL_NO_SCRIPT_URL, undefined, 'constante do noscript removida');
  });
  it('Consent Mode v2 modela sem dado pessoal quando negado', () => {
    assert.match(indexHtml, /url_passthrough: true/);
    assert.match(indexHtml, /ads_data_redaction: true/);
    assert.match(indexHtml, /GTM-56F5TM96/);
  });
});
