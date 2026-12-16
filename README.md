# CS2 Manager — 2.1.0

Gestor de equipas de Counter-Strike 2, construído com React, TypeScript e Vite.

## Funcionalidades
- Simulação MR12, overtime simplificado, estatísticas individuais, MVP e relatório de rondas.
- Economia por jogador, compras estratégicas e inventário persistente.
- Preparação tática TR/CT, funções individuais e veto BO3.
- Mercado de transferências, contratos, renovações e controlo salarial.
- Carreira persistente no navegador, calendário mensal, salários e progressão anual.
- Academia de jovens com scouting progressivo, atributos parcialmente ocultos, contratação, treino individual e promoção à equipa principal.
- **Staff da academia:** contratação de treinador dedicado, custo salarial mensal e bónus de desenvolvimento.
- **Competições da academia:** torneios Academy Open, dificuldade progressiva, prémios, reputação, registo de vitórias e evolução adicional dos jogadores.
- Novas entradas de jovens a cada época e envelhecimento dos jogadores.
- Gravações de carreira versão 2 com migração de dados anteriores e validação de dados da academia.
- Interface responsiva e testes automatizados com Vitest.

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
- `src/tactics.ts`: estilos táticos, modificadores e veto BO3.
- `src/economy.ts` e `src/inventory.ts`: economia e equipamento.
- `src/transfers.ts`: mercado, contratos, finanças e progressão da carreira.
- `src/youth.ts`: scouting, treino, staff, torneios e promoção de jovens.
- `src/career.ts`: gravação, validação e migração de carreira.
- `src/App.tsx` e `src/styles.css`: interface e experiência visual.

## Limitações conhecidas
A gravação é local ao navegador e dispositivo; ainda não existe sincronização cloud. As competições da academia são resolvidas por simulação estatística e ainda não têm adversários com plantéis persistentes, calendário de liga ou jogos visualizados ronda a ronda. O motor de partidas abstrai duelos e eventos táticos detalhados.
