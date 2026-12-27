-- CTO REVIEW ONLY — NOT A MIGRATION. Do not execute on a connected database.
-- CEO must approve eight durable, collision-free backend IDs and verify the
-- canonical HTTPS WebM assets against pwa2/scripts/approved-gift-assets.json.
-- Source identifiers below identify real assets, NOT registered gift IDs.
-- On 2026-12-27 the read-only catalog check returned zero of these eight.
-- Replace NULLs with independently approved IDs in a separately authorized
-- migration only. This draft writes nothing with NULL IDs and always rolls back.
begin;
with proposed(catalog_id,source_key,label,cost_coins,sort_order) as (
  values
    (null::text,'amethyst_rose','Amethyst Rose',50,200),
    (null::text,'crystal_heart','Crystal Heart',50,201),
    (null::text,'purple_shooting_star','Purple Shooting Star',50,202),
    (null::text,'purple_crystal_butterfly','Purple Crystal Butterfly',100,203),
    (null::text,'royal_crown','Royal Crown',200,204),
    (null::text,'mystic_dolphin','Mystic Dolphin',300,205),
    (null::text,'amethyst_dragon','Amethyst Dragon',400,206),
    (null::text,'royal_phoenix','Royal Phoenix',500,207)
), ready as (
  select count(*)=8 and count(distinct catalog_id)=8
      and bool_and(length(trim(catalog_id)) between 1 and 128)
      and not exists (
        select 1 from public.fameverse_gift_catalog existing
        join proposed p on existing.id=p.catalog_id
          or lower(existing.label)=lower(p.label)
          or existing.video_url='https://fameverse.app/gifts/'||p.source_key||'.webm'
      ) as authorized_mapped_set
  from proposed
)
insert into public.fameverse_gift_catalog
  (id,label,cost_coins,category,symbol,cinematic,video_url,active,sort_order)
select p.catalog_id,p.label,p.cost_coins,'fameverse','',true,
  'https://fameverse.app/gifts/'||p.source_key||'.webm',true,p.sort_order
from proposed p cross join ready
where ready.authorized_mapped_set
returning id,label,cost_coins,cinematic,video_url,active;
rollback;
