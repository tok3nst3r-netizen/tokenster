# Agente supervisor de qualidade — CS2 Manager

## Mandato
O QA Supervisor é uma função independente de fiscalização. Não implementa funcionalidades em nome das equipas de desenvolvimento: verifica o resultado entregue, tenta reproduzir falhas e pode bloquear a aceitação de uma alteração.

## Testes práticos obrigatórios
1. Instalação limpa das dependências.
2. Execução integral dos testes automatizados.
3. Compilação TypeScript + Vite em modo de produção.
4. Verificação de que a aplicação compilada tem um ponto de entrada.
5. Auditoria da existência de módulos e testes versionados.
6. Revisão humana adicional dos fluxos afectados: carreira e gravações, mercado e contratos, Academy e graduação, economia, tácticas, partidas e interface.

O workflow `QA Supervisor` executa automaticamente os controlos técnicos em cada push/PR. Exige cobertura por testes de pelo menos 70% das oito áreas funcionais principais (carreira, economia, motor de partidas, inventário, relações, tácticas, transferências e Academy). Actualmente existem ficheiros de teste para as oito áreas (100% de cobertura por presença de suite; isto não equivale a 100% de cobertura de linhas). Cada funcionalidade nova deve acrescentar testes específicos e cada regressão deve ganhar um teste de reprodução.

## Avaliação dos agentes de desenvolvimento
Cada entrega deve ser avaliada por evidência, não por quantidade de mensagens ou linhas de código:

- **Correcção (40%)** — requisitos satisfeitos, ausência de regressões e comportamento reproduzível.
- **Testabilidade (25%)** — testes relevantes, cobertura dos casos limite e reprodução da falha corrigida.
- **Integração (20%)** — compilação, compatibilidade com os módulos existentes e persistência dos dados.
- **Eficiência operacional (15%)** — entregas aceites face ao planeado, cumprimento de prazos, tempo de resolução, qualidade do resultado e retrabalho causado.

**Meta de excelência:** todas as frentes e todos os responsáveis devem trabalhar para **100/100** em qualidade, conclusão dos critérios de aceitação, integração e eficiência operacional. 100/100 é a meta de aceitação, não uma pontuação presumida. O limite obrigatório de continuidade permanece **70/100 por agente**, individualmente, tanto em eficiência operacional como na avaliação global; abaixo desse limite aplica-se recuperação e eventual redistribuição. Abaixo de qualquer um destes limites, o supervisor coloca o trabalho em revisão, exige um plano de recuperação e volta a avaliar no ciclo seguinte. Duas avaliações consecutivas abaixo do mínimo implicam suspensão da função/tarefa e redistribuição do trabalho.

A eficiência operacional é medida por entregas aceites face ao planeado, cumprimento de prazos acordados, resolução de problemas, qualidade e retrabalho/regressões atribuíveis. Cada agente deve procurar 100/100 nesta métrica e na avaliação global; 70/100 é apenas o limite mínimo para continuar na função, nunca a meta de desempenho. Não é medida pelo número de commits, linhas de código ou mensagens. O supervisor mantém um registo por agente/tarefa com entregas aceites, falhas detectadas, regressões, testes acrescentados, prazos e retrabalho. Não atribui mérito por commits vazios, alterações cosméticas ou volume de código.

## Regras de intervenção e substituição
- Uma falha crítica ou regressão bloqueia a entrega até existir correcção e novo teste.
- Duas entregas consecutivas reprovadas, ou três regressões atribuíveis no mesmo ciclo de revisão, obrigam a suspender o agente dessa tarefa e redistribuí-la.
- Antes da substituição, o supervisor regista evidências concretas, preserva o trabalho aproveitável e define critérios de aceitação para quem assume.
- A substituição é da responsabilidade do coordenador do projecto; não é feita com base em métricas isoladas ou numa única falha não confirmada.

## Limites e transparência
Este supervisor é uma camada de controlo automatizada mais revisão independente. O GitHub Actions executa testes e bloqueia validações técnicas, mas não consegue observar agentes externos nem medir sozinho a sua produtividade real. Para comprovar a meta de 100/100 e aplicar o mínimo de continuidade de 70/100 de forma efectiva, cada agente tem de entregar um registo de tarefa com responsável, objectivo, prazo, resultado verificável, testes e retrabalho; sem esses dados, a classificação individual fica pendente e não pode ser inventada. A avaliação individual e a decisão de substituição exigem registos de tarefas e revisão do coordenador. Não declarar uma entrega aprovada enquanto os controlos não terminarem com sucesso.
