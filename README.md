# CS2 Manager — 2.13.1

Jogo de gestão e simulação da carreira de um treinador de Counter-Strike 2, construído com React, TypeScript e Vite. O objetivo é gerir a equipa e tomar decisões competitivas reais antes, durante e entre rondas; as partidas são acompanhadas numa representação tática 2D dos mapas.

## Funcionalidades
- Simulação MR12, overtime simplificado, estatísticas individuais, MVP e relatório de rondas.
- Economia por jogador, compras estratégicas e inventário persistente.
- Preparação tática TR/CT, funções individuais e veto BO3.
- Mercado de transferências com jogadores fictícios, contratos, renovações e controlo salarial.
- **Mercado de free agents:** graduados da academia entram no mercado de transferências existente sem taxa de transferência e permanecem disponíveis até serem contratados, mesmo após a renovação anual do mercado.
- **Carreira e finanças:** calendário mensal, salários, custos operacionais recorrentes, saldo disponível e progressão anual dos jogadores. A carreira impede o avanço do mês quando o saldo não cobre os custos.
- **Academia de formação dos 9 aos 21 anos:** entrada de jovens dos 9 aos 16, scouting através de Ranked e FACEIT, treino individual e evolução anual; aos 22 anos os jogadores graduam-se e passam para o histórico de alumni. A promoção à equipa principal é permitida a partir dos 16 anos.
- **Staff da academia:** contratação de treinador dedicado, salário mensal recorrente de 4.000 $ e bónus de desenvolvimento.
- **Competições da academia:** torneios Academy Open e liga persistente com cinco jornadas, classificação, resultados e final de playoffs. Os campeões regionais aumentam a influência de scouting da região.
- Novas entradas de jovens a cada época, envelhecimento e graduação dos jogadores após completarem 21 anos.
- Gravações de carreira versão 2 com migração de dados anteriores e validação de dados da academia.
- Interface responsiva, transições animadas e testes automatizados com Vitest.

## Aplicação desktop para Windows

O GitHub Actions compila automaticamente a aplicação para Windows. Na página **Actions**, abre a execução mais recente de **Windows Desktop Build** e descarrega o artefacto **CS2-Manager-Windows**. Inclui:
- Instalador Windows: cria atalhos no ambiente de trabalho e menu Iniciar.
- Executável portátil: permite abrir o jogo sem instalação.

Para compilar localmente num ambiente Windows:
```bash
npm install
npm run desktop:build
```
Os executáveis são gerados na pasta `release`.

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
- `src/engine.ts`: motor abstrato de partidas, decisões táticas, resultados e estatísticas; não reproduz o motor físico/3D do CS2.
- `src/tactics.ts`: estilos táticos, modificadores e veto BO3.
- `src/economy.ts` e `src/inventory.ts`: economia e equipamento.
- `src/transfers.ts`: mercado, contratos, finanças e progressão da carreira.
- `src/youth.ts`: scouting, treino, staff, torneios, liga, playoffs e promoção de jovens.
- `src/career.ts`: gravação, validação e migração de carreira.
- `src/App.tsx` e `src/styles.css`: interface e experiência visual.

## Âmbito da simulação de partidas
As partidas são simuladas com base em padrões competitivos de CS2: economia, funções, posicionamento, rotas, controlo de zonas, utilitários, leitura do adversário, decisões no início e durante as rondas, pós-plant e gestão de fim de ronda. O mapa 2D é a representação visual da simulação, não uma reconstrução física 3D. A prioridade é ligar os eventos e decisões do motor à apresentação visual do mapa, com layouts táticos próprios para cada mapa.

## Limitações conhecidas
A gravação é local ao navegador e dispositivo; ainda não existe sincronização cloud. A liga de academias usa adversários e classificação persistentes, mas os jogos são resolvidos por simulação de resultado; não existe ainda transmissão ronda a ronda. O motor de partidas abstrai duelos e eventos táticos detalhados.


## Reprodução tática 2D da ronda
O motor emite quadros cronológicos partilhados com o mapa tático: deslocações de abertura, rotações após ordens do treinador, lançamento e queda de utilitários, efeitos de área, posição/estado da C4 e eliminações. A interface reproduz esses quadros de forma animada e só apresenta a decisão seguinte quando o segmento de jogo termina. A representação atual é assumidamente esquemática; perfis cartográficos fiéis e verificados por mapa continuam a ser uma etapa de desenvolvimento separada.


## Career management navigation

The career hub provides dedicated screens for champions, FACEIT prospects, Ranked prospects, players, teams, club finances, career history, and season planning. Season planning includes separate training and individual-player development views. Post-plant retake/save decisions are presented only when the managed team is playing CT.
