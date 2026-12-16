# CS2 Manager — 2.0.0

Gestor de equipas de Counter-Strike 2, construído com React, TypeScript e Vite.

## Funcionalidades
- Simulação MR12 com overtime simplificado, estatísticas individuais, MVP e relatório de rondas.
- Economia por jogador, compras estratégicas, inventário persistente, sobrevivência e recolha simplificada de armas.
- Preparação tática TR/CT com estilos, agressividade, ritmo, utilitários, risco e adequação de funções.
- Veto BO3 configurável com os sete mapas do conjunto competitivo.
- Plantel de cinco jogadores, mercado de transferências, contratos, renovações e controlo salarial.
- Carreira persistente no navegador, calendário mensal, pagamento de salários e progressão anual.
- **Academia de jovens:** geração de prospectos, scouting progressivo, atributos parcialmente ocultos, contratação para a academia, foco de treino individual e desenvolvimento mensal.
- **Promoção à equipa principal:** troca de um titular, criação de contrato profissional e validação automática do limite salarial.
- Gravações de carreira versão 2, com migração automática das gravações versão 1 sem perder o progresso existente.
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
- `src/youth.ts`: prospeção, scouting, treino e promoção de jovens.
- `src/career.ts`: gravação, validação e migração de carreira.
- `src/App.tsx` e `src/styles.css`: interface e experiência visual.

## Limitações conhecidas
A gravação é local ao navegador e dispositivo; ainda não existe sincronização cloud. O treino de jovens usa uma simulação determinística simplificada e não inclui ainda equipas sub-19 jogáveis, staff técnico ou torneios de academia. O motor de partidas abstrai duelos e eventos táticos detalhados.
