# CS2 Manager — 1.9.0

Gestor de equipas de Counter-Strike 2, construído com React, TypeScript e Vite.

## Funcionalidades
- Simulação de partidas MR12, com troca de lados, overtime simplificado e modificadores táticos por lado.\n- Sala tática com estilos TR/CT, agressividade, ritmo, foco em utilitários, risco e adequação de funções.\n- Veto automático BO3 com cinco ações de ban/pick e decisão no mapa final.\n- Pool competitivo atualizado: Ancient, Anubis, Cache, Dust II, Inferno, Mirage e Nuke.
- Simulação de rondas, métodos de vitória, MVP e estatísticas individuais.
- Economia por jogador com saldo, compras automáticas e recompensas por ronda.
- Inventário persistente: armas e armadura mantidas por sobreviventes.
- Jogadores eliminados perdem equipamento; armas podem ser recolhidas por colegas sem arma.
- Compras ajustadas ao equipamento transportado, evitando recompras de arma e armadura.
- Registo de sobreviventes e drops por ronda, com painel de inventário pós-jogo.
- Estratégias de compra: equilibrada, compra completa, force buy, eco e manual por jogador.
- Preferência individual de arma, com adaptação automática às restrições de CT/T e ao orçamento.
- Escada de bónus por derrotas consecutivas, com descida gradual após vitórias.
- Recompensas por vitória, bomba, defuse e eliminações.
- Limite de dinheiro de $16.000.
- Seleção de mapa, edição de nomes do lineup e histórico da sessão.
- Dashboard pós-jogo com saldo individual, gastos e reservas por ronda.
- Mercado de transferências com 15 jogadores gerados, valores e salários calculados pelas capacidades e potencial.
- Contratos de 1 a 5 anos, orçamento de transferências e limite de massa salarial mensal.
- Negociação transacional: pagamento da taxa, substituição de um titular, atualização do contrato e remoção do jogador do mercado.
- Carreira persistente com gravação automática local e recuperação após reabrir o navegador.
- Calendário de época e mês, pagamento de salários a partir do caixa operacional e controlo de liquidez.
- Contratos com contagem decrescente, alertas de renovação e extensões de 1 a 5 anos.
- Progressão anual de atributos dos jogadores até ao potencial individual.
- Interface responsiva e testes automatizados para motor, economia, transferências e carreira.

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
- `src/engine.ts`: motor de partidas, resultados, estatísticas e aplicação de táticas.\n- `src/tactics.ts`: estilos táticos, modificadores por mapa/função e veto BO3.
- `src/economy.ts`: compras, preços, bónus, prémios e gestão de dinheiro.
- `src/inventory.ts`: equipamento persistente e recolha simplificada de armas.
- `src/transfers.ts`: mercado, avaliação de jogadores, contratos, renovações e progressão mensal/anual.
- `src/career.ts`: serialização, validação e recuperação da gravação da carreira.
- `src/App.tsx`: interface e estado de apresentação.
- `src/styles.css`: sistema visual responsivo.
- `src/*.test.ts`: testes unitários com Vitest.

## Limitações conhecidas
A simulação modela sobrevivência, transporte de armas/armadura, recolha simplificada de armas largadas e preferências manuais de compra por jogador. Ainda não modela munições, estado detalhado das armas ou drops manuais durante a ronda. O motor continua a abstrair duelos e eventos táticos; o overtime usa uma aproximação simplificada.

## Próximos passos
1. Inventário persistente, sobrevivência e drops de armas.
2. Compra manual por jogador e coordenação de equipa.
1. Histórico de carreira persistente, renovações e rescisões contratuais.
2. Sistema tático, veto de mapas e preparação.
3. Academia, jovens talentos e evolução de atributos.
4. Empacotamento desktop com Tauri e persistência SQLite.
