# CS2 Manager — 1.4.0

Gestor de equipas de Counter-Strike 2, construído com React, TypeScript e Vite.

## Funcionalidades
- Simulação de partidas MR12, com troca de lados e overtime simplificado.
- Simulação de rondas, métodos de vitória, MVP e estatísticas individuais.
- Economia por jogador com saldo, compras automáticas e recompensas por ronda.
- Estratégias de compra: equilibrada, compra completa, force buy e eco.
- Escada de bónus por derrotas consecutivas, com descida gradual após vitórias.
- Recompensas por vitória, bomba, defuse e eliminações.
- Limite de dinheiro de $16.000.
- Seleção de mapa, edição de nomes do lineup e histórico da sessão.
- Dashboard pós-jogo com saldo individual, gastos e reservas por ronda.
- Interface responsiva e testes automatizados para o motor e economia.

## Executar localmente
```bash
npm install
npm run dev
```

## Verificações
```bash
npm test
npm run build
```

## Arquitetura
- `src/engine.ts`: motor de partidas, resultados e estatísticas.
- `src/economy.ts`: compras, preços, bónus, prémios e gestão de dinheiro.
- `src/App.tsx`: interface e estado de apresentação.
- `src/styles.css`: sistema visual responsivo.
- `src/*.test.ts`: testes unitários com Vitest.

## Limitações conhecidas
A economia e as compras já influenciam a força da equipa por ronda, mas a simulação ainda não modela inventário persistente de armas, munições, sobrevivência individual, drops entre jogadores ou compras manuais por jogador. O motor continua a abstrair duelos e eventos táticos; o overtime usa uma aproximação simplificada.

## Próximos passos
1. Inventário persistente, sobrevivência e drops de armas.
2. Compra manual por jogador e coordenação de equipa.
3. Sistema tático, veto de mapas e preparação.
4. Carreira persistente, transferências e gestão financeira.
5. Empacotamento desktop com Tauri e persistência SQLite.
