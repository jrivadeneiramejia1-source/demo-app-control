# Dónde van los tickets: GitHub Issues

Los tickets y specs de este repo son issues de GitHub (`jrivadeneiramejia1-source/demo-app-control`). Todo se hace con el CLI `gh`.

> **El repo es público.** Los issues también: solo datos inventados (ver `CLAUDE.md`). Nada de nombres de personas más allá del organigrama autorizado, ni correos, cédulas, teléfonos, claves o tokens.

## Cómo se hace

- **Crear un issue**: `gh issue create --title "..." --body-file <archivo>` (o un heredoc para cuerpos de varias líneas).
- **Leer un issue**: `gh issue view <número> --json number,title,body,labels,comments`.
- **Listar issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`, con filtros `--label` y `--state` según haga falta.
- **Issue hijo de otro (sub-issue)**: `gh issue create --parent <padre> ...`, o después `gh issue edit <padre> --add-sub-issue <hijo>`. Si no se puede, poner `Parte de #<padre>` al inicio del cuerpo del hijo.
- **Bloqueos**: las dependencias nativas de GitHub. `gh issue create --blocked-by <n>,<n> ...` o `gh issue edit <hijo> --add-blocked-by <bloqueador>`. Si no se puede, poner `Bloqueado por: #<n>, #<n>` al inicio del cuerpo. Un ticket se puede empezar cuando todos sus bloqueadores están cerrados.
- **Contar bloqueadores abiertos**: `gh api repos/jrivadeneiramejia1-source/demo-app-control/issues/<n> --jq .issue_dependencies_summary.blocked_by` (0 = se puede empezar).
- **Comentar**: `gh issue comment <número> --body-file <archivo>`.
- **Poner / quitar etiquetas**: `gh issue edit <número> --add-label "..."` / `--remove-label "..."`.
- **Cerrar**: primero explicar con `gh issue comment <número> ...`, después `gh issue close <número>`.

`gh` saca el repo de `git remote -v`. Crear issues solo en este repo, nunca en `mattpocock/skills`.

## Pull requests como pedidos

**PRs como pedidos: no.** _(Poner `sí` si los PRs de afuera se tratan como pedidos; `/triage` lee esta marca.)_

## Cuando una skill dice «publicar en el tracker»

Crear un issue de GitHub.

## Cuando una skill dice «traer el ticket»

Leerlo como en **Leer un issue**.

## Wayfinder

Lo usa `/wayfinder`. El **mapa** es un issue con la etiqueta `wayfinder:map`; cada ticket es un sub-issue del mapa con la etiqueta `wayfinder:<tipo>` (`research`/`prototype`/`grilling`/`task`). Al tomarlo se asigna con `gh issue edit <n> --add-assignee @me`; al resolverlo se comenta la respuesta, se cierra y se agrega el resumen con enlace en «Decisiones hasta ahora» del mapa.
