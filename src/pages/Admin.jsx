import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { AppShell, Button, Chip, Container, EmptyState, ErrorText, Icon, RequestRow, ScrollArea } from '../design-system/index.js'
import { useToast, useToastPlacement, when } from '../util.jsx'
import { usePlatform } from '../ui/usePlatform.js'
import { TopRow } from '../ui/chrome.jsx'
import { t } from '../i18n/index.js'

const FILTERS = [['pending', 'Pending'], ['approved', 'Approved'], ['declined', 'Declined']]
const LOOK = Object.fromEntries(FILTERS)   // shown through t()

// Invite requests: desktop only in the design; on a phone the same page scrolls in one column.
export default function Admin() {
  const m = usePlatform() === 'mobile'
  const [rows, setRows] = useState(null), [filter, setFilter] = useState('pending'), [err, setErr] = useState(''), [busy, setBusy] = useState('')
  const toast = useToast()
  useToastPlacement(m ? 'mobile' : 'fixed')
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('invite_requests').select('*').order('created_at', { ascending: false }).then(r => r, () => ({ error: true }))
    error ? setErr(t('Could not load requests. Check your connection and reload.')) : (setErr(''), setRows(data))
  }, [])
  useEffect(() => { load() }, [load])

  async function setStatus(r, status) {
    const { error } = await supabase.from('invite_requests').update({ status }).eq('id', r.id).then(x => x, () => ({ error: true }))
    if (error) { setErr(t('Could not update {email}. Try again in a moment.', { email: r.email })); return false }
    setRows(xs => xs.map(x => x.id === r.id ? { ...x, status } : x))
    return true
  }
  async function approve(r) {
    setBusy(r.id); setErr('')
    const { data, error } = await supabase.functions.invoke('invite-user', { body: { email: r.email } }).then(x => x, () => ({ error: true }))
    setBusy('')
    if (error || data?.error) return setErr(t('Could not send the invite to {email}. Check the invite-user function logs.', { email: r.email }))
    setRows(xs => xs.map(x => x.id === r.id ? { ...x, status: 'approved' } : x))
    toast(data?.alreadyRegistered ? t('{email} already has an account', { email: r.email }) : t('Invite emailed to {email}', { email: r.email }))
  }
  async function decline(r) {
    const prev = r.status
    if (await setStatus(r, 'declined')) toast(t('{email} declined', { email: r.email }), { undo: () => setStatus(r, prev), ms: 6000 })
  }
  async function reopen(r) { if (await setStatus(r, 'pending')) toast(t('{email} moved back to pending', { email: r.email })) }

  const list = (rows || []).filter(r => r.status === filter)
  const count = s => (rows || []).filter(r => r.status === s).length
  const body = (
    <>
      <TopRow admin>
        <Button variant="secondary" compact href="#/" style={{ gap: 8 }}><Icon name="back" size={16} />{t('Your books')}</Button>
      </TopRow>
      <div style={{ padding: m ? '28px 0 20px' : '40px 0 20px' }}>
        <h1 className={m ? 'mobile-title' : 'desktop-title'} style={{ margin: 0, letterSpacing: '-0.02em' }}>{t('Invite requests')}</h1>
        <div style={{ marginTop: 6, fontSize: 14, lineHeight: 1.6, color: 'var(--text-muted)', maxWidth: 620 }}>
          {t('Approving sends the person an email with a sign-in link and lets them create their account. Declining sends nothing.')}
        </div>
      </div>
      <div role="group" aria-label={t('Filter requests')} style={{ display: 'flex', gap: 'var(--space-8)', flexWrap: 'wrap', marginBottom: 'var(--space-20)' }}>
        {FILTERS.map(([id, label]) => <Chip key={id} size={m ? 'touch' : 'lg'} selected={filter === id} count={rows ? count(id) : undefined} onClick={() => setFilter(id)}>{t(label)}</Chip>)}
      </div>
      {err && <ErrorText style={{ marginBottom: 12 }}>{err}</ErrorText>}
      {!rows && !err && <EmptyState>{t('Loading requests…')}</EmptyState>}
      {rows && list.length === 0 && <EmptyState style={{ margin: '32px 0' }}>{filter === 'pending' ? t('No requests waiting. New requests will appear here.') : t('Nothing here yet.')}</EmptyState>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-12)' }}>
        {list.map(r => (
          <RequestRow key={r.id} email={r.email} status={r.status} statusLabel={t(LOOK[r.status])} note={r.note || t('No note left.')} when={when(r.created_at)}
            actions={r.status === 'pending'
              ? <div style={{ display: 'flex', gap: 'var(--space-8)' }}>
                <Button onClick={() => approve(r)} disabled={busy === r.id} aria-label={t('Approve {email}', { email: r.email })}>{busy === r.id ? t('Sending…') : t('Approve')}</Button>
                <Button variant="secondary" compact onClick={() => decline(r)} aria-label={t('Decline {email}', { email: r.email })}>{t('Decline')}</Button>
              </div>
              : <Button variant="secondary" compact onClick={() => reopen(r)} aria-label={t('Move {email} back to pending', { email: r.email })}>{t('Back to pending')}</Button>} />
        ))}
      </div>
      <div style={{ marginTop: 'var(--space-32)', paddingTop: 'var(--space-20)', borderTop: '1px solid var(--divider)', fontSize: 13, lineHeight: 1.6, color: 'var(--text-muted)', maxWidth: 660 }}>
        {t('Only accounts marked as admin can see this page. Approving runs a server function that holds the private invite key, so the key never reaches the browser.')}
      </div>
    </>
  )
  return m
    ? <AppShell platform="mobile"><ScrollArea>{body}</ScrollArea></AppShell>
    : <AppShell><Container width="narrow" style={{ padding: '32px 40px 64px' }}>{body}</Container></AppShell>
}
