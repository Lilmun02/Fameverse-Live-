const MAX_TEXT_CODE_UNITS = 1024

function text(value) {
  if (typeof value !== 'string') return 'Unavailable'
  let shown = Math.min(value.length, MAX_TEXT_CODE_UNITS)
  // Do not split a valid surrogate pair at the cutoff. Lone surrogates are
  // preserved as JSON escapes, and all lengths count UTF-16 code units.
  if (shown < value.length && value.charCodeAt(shown - 1) >= 0xd800 && value.charCodeAt(shown - 1) <= 0xdbff &&
    value.charCodeAt(shown) >= 0xdc00 && value.charCodeAt(shown) <= 0xdfff) shown--
  // JSON quoting preserves empty strings, quotes and backslashes. Escape spaces,
  // controls, invisible characters and combining marks to show those code units;
  // glyph shaping may still look alike. Bound the prefix before escaping it.
  const escaped = JSON.stringify(value.slice(0, shown)).replace(/[\p{White_Space}\p{Default_Ignorable_Code_Point}\p{C}\p{M}]/gu, character =>
    character.split('').map(unit => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`).join(''))
  return shown < value.length ? `${escaped} (truncated: ${shown} of ${value.length} UTF-16 code units shown)` : escaped
}

function revision(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 1 ? String(value) : 'Unavailable'
  if (typeof value !== 'string' || value.length > 19 || !/^[1-9]\d*$/.test(value) ||
    (value.length === 19 && value > '9223372036854775807')) return 'Unavailable'
  return value
}

// Require an explicit offset; never interpret an unzoned time in the browser's
// locale. Keep PostgreSQL's fractional precision when converting to UTC.
function timestamp(value) {
  // The longest supported form has six fractional digits and a numeric offset.
  if (typeof value !== 'string' || value.length > 32) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value)
  if (!match) return null
  const [, year, month, day, hour, minute, second, fraction, zone] = match
  const y = Number(year), m = Number(month), d = Number(day)
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (!y || m < 1 || m > 12 || d < 1 || d > days[m - 1] || Number(hour) > 23 ||
    Number(minute) > 59 || Number(second) > 59 ||
    (zone !== 'Z' && (Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4, 6)) > 59))) return null
  const instant = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}${zone}`)
  if (!Number.isFinite(instant.getTime())) return null
  const iso = instant.toISOString()
  if (!/^\d{4}-/.test(iso) || iso.startsWith('0000-')) return null
  return `${iso.slice(0, 19)}.${fraction || '000'}Z`
}

function updatedAt(value) {
  if (typeof value !== 'string') return 'Updated at: Unavailable'
  const normalized = timestamp(value)
  return normalized ? `Updated at (UTC): ${normalized}` : `Updated at (Unconverted source): ${text(value)}`
}

export default function OwnerSystemRecord({ item }) {
  const record = item && typeof item === 'object' && !Array.isArray(item) ? item : {}
  return <article className="fv-oc-record"><div className="fv-oc-record-copy">
    <strong>Channel: {text(record.channel)}</strong>
    <span>Backend revision: {revision(record.backend_revision)}</span>
    <span>Release label: {text(record.release_label)}</span>
    <span>{updatedAt(record.updated_at)}</span>
  </div></article>
}
