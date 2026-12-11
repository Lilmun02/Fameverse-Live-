// The injected SQL connection must be service-only. The private schema checks
// the trusted actor and expected revision again within each operation.
const draft = row => row && ({
  ...row.payload, revision:Number(row.revision), qaRevision:row.qa_revision == null ? null : Number(row.qa_revision),
})
export function makeStudioRecords(query) {
  const head = async (actor, giftId = null) =>
    (await query('select * from gift_studio_private.read_head($1,$2)', [actor,giftId])).rows
  return {
    list: async actor => (await head(actor)).map(draft).sort((a,b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
    read: async (actor, giftId) => draft((await head(actor, giftId))[0]) || null,
    revisions: async (actor, giftId) =>
      (await query('select * from gift_studio_private.read_revisions($1,$2)', [actor,giftId])).rows
        .map(row => ({revision:Number(row.revision), operation:row.operation, currentQa:row.current_qa})),
    change: async ({actor,giftId,expectedRevision,operation,payload,restore=null,confirmed=false,render}) => {
      try {
        const {rows:[result]} = operation === 'stage_qa' ? await query(
          'select gift_studio_private.stage_qa_render($1,$2,$3,$4,$5::jsonb) as revision',
          [actor,giftId,expectedRevision,confirmed,JSON.stringify(render)]) : await query(
          'select gift_studio_private.change_revision($1,$2,$3,$4,$5::jsonb,$6,$7) as revision',
          [actor,giftId,expectedRevision,operation,payload ? JSON.stringify(payload) : null,restore,confirmed])
        // Read the exact transaction receipt's revision, not a possibly newer head.
        const {rows} = await query('select * from gift_studio_private.read_revisions($1,$2) where revision = $3',
          [actor,giftId,result.revision])
        if (rows.length !== 1) throw new Error('Gift Studio receipt unavailable.')
        return draft({...rows[0], qa_revision:rows[0].current_qa ? result.revision : null})
      } catch (cause) {
        if (cause.code === '40001') throw Object.assign(new Error('This draft changed. Reload it.'), {status:409})
        if (cause.code === '22023') throw Object.assign(new Error('The revision request could not be applied.'), {status:400})
        if (cause.code === '42501') throw Object.assign(new Error('Gift Studio access denied.'), {status:403})
        throw cause
      }
    },
  }
}
