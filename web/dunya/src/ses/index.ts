// S0 saplaması → P1. Ses servisi (MIMARI.md §6.1): ilk dilimde yalnız arayüz ve sessiz gerçekleme.

import type { SesServisi } from '../cekirdek/arayuzler.ts';

export function sesKur(): SesServisi {
  return {
    ortam() {},
    cal() {},
    sessiz() {},
  };
}
