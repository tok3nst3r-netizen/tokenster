# CS2 Manager — 1.3.0

Gestor de equipas de Counter-Strike 2, construído com React, TypeScript e Vite.

## Funcionalidades desta versão
- Simulação de partidas em formato MR12.
- 24 rondas regulamentares, troca de lados após 12 rondas e overtime em blocos de seis rondas.
- Simulação de resultados, rondas, métodos de vitória e estatísticas individuais.
- Rating individual calculado a partir de kills, deaths e assists.
- Seleção de mapa e edição dos nomes do lineup.
- Histórico local da sessão e interface responsiva.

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
- `src/engine.ts`: domínio e motor determinístico no contrato de dados (aleatoriedade controlada pela simulação).
- `src/App.tsx`: interface e estado de apresentação.
- `src/styles.css`: sistema visual responsivo.

## Próximos passos
1. Testes automatizados do motor e seeds reproduzíveis.
2. Economia por ronda, compras e equipamento.
3. Táticas, veto de mapas e preparação.
4. Carreira persistente, transferências e gestão financeira.
5. Empacotamento desktop com Tauri e persistência SQLite.

O formato MR12 implementa 12 rondas por lado e vitória regulamentar à 13.ª ronda; o empate 12-12 ativa overtime. As regras de torneio podem variar nos detalhes de overtime.