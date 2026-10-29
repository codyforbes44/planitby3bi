<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- App brand images use CDN asset pointers consistently in navigation, sidebar, and document-head icons; retain local raster favicon fallbacks for browser compatibility.
- Leaf routes own page-specific metadata through pageMeta or appMeta; the root keeps document-wide tags only to avoid duplicate search and social previews.
- Public educational guides use standalone leaf routes and the shared marketing layout, with footer discovery links and entries in PUBLIC_ROUTES so the existing sitemap includes them.
- All ElevenLabs profile saves and workspace syncs compose prompt, greeting, and voice through profileAgentPatch; profile targets take precedence over same-owner assignments and abort on lookup errors or ownership ambiguity to prevent generic syncs overwriting personalization.
- Audit actor labels use the shared null-safe auditActorLabel helper in cards, tables, and details because automated jobs intentionally write null actors.
