# Plano de conclusão — equipas de desenvolvimento CS2 Manager

## Modelo de trabalho e regras

Este documento define 18 perfis de trabalho especializados, distribuídos por seis frentes de conclusão. São atribuições e contratos de trabalho para execução/revisão; não significam que 18 processos autónomos estejam atualmente em execução.

Cada frente tem três responsáveis distintos:
1. **Implementação** — entrega código funcional na sua área.
2. **Integração** — verifica compatibilidade com os restantes sistemas, saves e interface.
3. **Testes e otimização** — cria testes práticos, procura regressões, mede desempenho e documenta resultados.

### Meta de conclusão e critério individual
- Meta de excelência para cada responsável e frente: **100/100**, demonstrada por requisitos concluídos, testes, integração limpa, documentação e ausência de regressões conhecidas.
- Limite mínimo individual para continuar na função: **70/100 por responsável**, nunca uma média de equipa. 70 é o limiar de intervenção, não a meta.
- Medição baseada em entregas aceites face ao planeado, cumprimento de prazos, resolução de problemas, qualidade e retrabalho/regressões atribuíveis.
- Sem registos verificáveis, a classificação fica **PENDENTE**; não se inventam percentagens.
- Objetivo de cada ciclo: aproximar a entrega de 100/100 com evidência verificável. Abaixo de 70: plano de recuperação e nova avaliação. Duas avaliações consecutivas abaixo do mínimo: suspender a atribuição e redistribuir o trabalho.
- O supervisor pode bloquear uma entrega com falhas críticas, testes ausentes, regressões ou saves incompatíveis.

## Frente 1 — Circuito internacional completo

**Objetivo:** transformar o apuramento atual numa competição jogável de princípio ao fim.

- **Agente 1A — Estrutura competitiva:** desenhar e implementar fases, brackets, rondas, regras de qualificação, byes, desempates e final.
- **Agente 1B — Simulação e resultados:** integrar jogos dos clubes, resultados, avanço de rondas, campeão, prémios e histórico de épocas.
- **Agente 1C — QA competitivo:** testar brackets com números variáveis de clubes, regiões sem qualificados, empates, saves/reloads e progressão sem jogos duplicados.

**Critério de aceitação:** uma época internacional pode ser iniciada, disputada e concluída, com campeão e resultados persistidos.

## Frente 2 — Calendário e progressão da carreira

**Objetivo:** ligar competições, calendário mensal, época e eventos da carreira sem conflitos.

- **Agente 2A — Calendário:** calendário de jogos, datas, descanso e conflitos de agenda.
- **Agente 2B — Integração da carreira:** sincronizar calendário com avanço mensal/anual, qualificações, mercado, contratos e evolução regional.
- **Agente 2C — Testes temporais:** cobrir transições de mês/época, eventos simultâneos, partidas adiadas e carregamento de saves antigos.

**Critério de aceitação:** calendário coerente, sem eventos perdidos ou duplicados, e compatibilidade com saves anteriores.

## Frente 3 — Gestão de clubes, classificação e prémios

**Objetivo:** tornar o desempenho dos clubes identificável e consequente em todas as competições.

- **Agente 3A — Identidade e estatísticas:** consolidar identidade estável dos clubes e registos por competição/época.
- **Agente 3B — Consequências desportivas:** implementar reputação, prémios, orçamento, prestígio, classificação e impacto na região.
- **Agente 3C — Integridade de dados:** validar identidades, evitar duplicações e testar resultados, tabelas, prémios e migração de dados.

**Critério de aceitação:** cada clube mantém histórico consistente e os resultados afetam apenas os clubes/regiões corretos.

## Frente 4 — Simulação de partidas e inteligência dos adversários

**Objetivo:** aumentar profundidade, consistência e legibilidade das partidas.

- **Agente 4A — Motor de jogo:** otimizar rondas, economia, equipamento, lados, mapas e aplicação das táticas.
- **Agente 4B — IA e adaptação:** melhorar decisões dos adversários, adaptação a estratégias repetidas e comportamento por estilo.
- **Agente 4C — Validação competitiva:** testar equilíbrio, casos extremos, full eco, mudanças de lado, overtime e reprodutibilidade.

**Critério de aceitação:** resultados e economia coerentes, táticas com impacto observável e sem estados impossíveis.

## Frente 5 — Interface, experiência e acessibilidade

**Objetivo:** tornar todos os sistemas completos, navegáveis e claros para o jogador.

- **Agente 5A — UX e navegação:** rever menus, fluxos, hierarquia visual, responsividade e transições.
- **Agente 5B — Componentes visuais:** melhorar painéis de torneios, clubes, calendário, dossiers e feedback de ações.
- **Agente 5C — Acessibilidade e QA visual:** testar teclado, foco, contraste, estados vazios/erro, tamanhos de ecrã e consistência.

**Critério de aceitação:** funcionalidades principais acessíveis pela interface, sem controlos sem ação, bloqueios ou informação contraditória.

## Frente 6 — Persistência, desempenho, segurança e lançamento

**Objetivo:** preparar uma versão estável, recuperável e distribuível.

- **Agente 6A — Persistência:** rever serialização, validação, migração e recuperação de saves.
- **Agente 6B — Desempenho e segurança:** analisar renderização, dependências, Electron, permissões e superfície de ataque.
- **Agente 6C — Release e testes finais:** validar CI, QA Supervisor, build web, empacotamento Windows, artefactos e checklist de lançamento.

**Critério de aceitação:** saves recuperáveis, zero falhas críticas conhecidas, pipeline verde e instalador/versão portátil publicados.

## Supervisor independente — controlo transversal

O Supervisor não substitui os responsáveis das frentes. Deve:
- verificar entregas e testes de cada frente;
- registar evidências e eficiência individual, sem pontuações inventadas;
- bloquear integrações que causem regressões;
- confirmar compatibilidade entre módulos;
- exigir CI, auditoria de dependências, testes e build;
- recomendar substituição/redistribuição quando o limiar individual não for cumprido.

## Ordem de execução e dependências

1. Frente 1 e Frente 2: circuito internacional e calendário devem evoluir em conjunto.
2. Frente 3: identidade e histórico dos clubes alimentam qualificação e consequências.
3. Frente 4: aprofundar simulação e IA sem quebrar a economia/táticas já existentes.
4. Frente 5: expor os fluxos completos e testar a experiência integrada.
5. Frente 6: endurecimento, regressão integral e release final contínuo.

As três funções de cada frente trabalham em cooperação sobre um objetivo partilhado: planeamento conjunto, implementação com revisão cruzada e validação independente. As frentes 1, 2 e 3 partilham contratos de dados e devem sincronizar alterações antes de integrar; a frente 4 revê os impactos no motor de jogo; a frente 5 integra a interface após estabilização das APIs; a frente 6 executa a regressão transversal. Cada alteração partilhada exige revisão de pelo menos outro responsável e aprovação do Supervisor. As frentes podem avançar em paralelo quando não alteram os mesmos ficheiros/contratos, com integração sequencial para evitar conflitos.

## Estado inicial
- Perfis definidos: 18.
- Frentes de desenvolvimento: 6.
- Agentes efetivamente em execução nesta sessão: não há processos autónomos confirmados.
- Meta de eficiência individual: 100/100; classificação efetiva: PENDENTE até existirem registos de execução verificáveis. Não declarar agentes a 100% sem evidência nem afirmar que processos autónomos estão ativos.
- Próximo marco: circuito internacional completo, integrado no calendário da carreira.\n- Protocolo de cooperação: planeamento conjunto, revisão cruzada, contratos partilhados, integração sequencial e QA transversal.
