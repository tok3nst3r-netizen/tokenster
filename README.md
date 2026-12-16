# CS2 Manager — 2.11.0

Gestor de equipas de Counter-Strike 2, construído com React, TypeScript e Vite.

## Funcionalidades
- Simulação MR12, overtime simplificado, estatísticas individuais, MVP e relatório de rondas.
- Economia por jogador, compras estratégicas e inventário persistente.
- Preparação tática TR/CT, funções individuais e veto BO3.
- Mercado de transferências, contratos, renovações e controlo salarial.
- **Gerações fictícias de jogadores:** novos talentos criados deterministicamente em cada época, com nome, nacionalidade, idade, função, personalidade, potencial e atributos próprios. O mercado envelhece, renova-se e mantém dimensão controlada.
- Carreira persistente no navegador, calendário mensal, salários e progressão anual.
- **Academia de formação dos 9 aos 21 anos:** entrada de jovens dos 9 aos 16, scouting, treino individual e evolução anual; os jogadores podem continuar a treinar até aos 21 anos e só depois passam para o histórico de alumni, com possibilidade de recontratar graduados para a equipa principal ou aceitar propostas profissionais de outros clubes. A promoção à equipa principal é permitida a partir dos 16 anos.
- **Staff da academia:** contratação de treinador dedicado, custo salarial mensal e bónus de desenvolvimento.
- **Competições da academia:** torneios Academy Open e liga persistente com cinco jornadas, classificação, resultados e final de playoffs.
- Novas entradas de jovens a cada época, envelhecimento e graduação dos jogadores após completarem 21 anos.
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
- `src/youth.ts`: scouting, treino, staff, torneios, liga, playoffs e promoção de jovens.
- `src/career.ts`: gravação, validação e migração de carreira.
- `src/App.tsx` e `src/styles.css`: interface e experiência visual.

## Limitações conhecidas
A gravação é local ao navegador e dispositivo; ainda não existe sincronização cloud. A liga de academias usa adversários e classificação persistentes, mas os jogos são resolvidos por simulação de resultado; não existe ainda transmissão ronda a ronda. O motor de partidas abstrai duelos e eventos táticos detalhados.


### Carreiras profissionais dos alumni
- Jogadores graduados aos 22 anos recebem propostas profissionais fictícias, ajustadas ao potencial e à avaliação individual.
- Podem aceitar uma proposta externa, ficando registados o clube, salário, duração do contrato e histórico da carreira.
- Jogadores já contratados por outro clube deixam de estar disponíveis para recontratação direta.

- Os graduados entram diretamente no mercado de transferências existente como free agents, sem taxa de transferência. A contratação usa o fluxo normal de negociação e contrato; o estado profissional é sincronizado com o histórico da academia.
