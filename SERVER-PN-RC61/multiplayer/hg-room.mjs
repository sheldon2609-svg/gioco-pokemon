// Independent boot-only identity; no DS memory layout or randomizer.
export const HG_PROFILE='hg-expanded-boot-v1';
export const HG_SHA='8ca9e587ae7070d0497fe61132e8e0366e1890d80e6820ad5c096aaa13a3bc96';
export const isHgRoom=r=>r?.config?.expandedProfile===HG_PROFILE;
export const hgRequested=r=>r?.expandedRequested===true&&r.expandedGame==='SoulSilver';
