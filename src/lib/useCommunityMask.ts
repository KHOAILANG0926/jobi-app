import { useCallback, useEffect, useState } from 'react'
import { randomNick } from './communityBoard'
import { kvLocal } from './kvStore'

const NICK = 'vgb:cd-nick', COMPANY = 'vgb:cd-company'
const read = (k: string) => { try { return kvLocal.get(k) ?? '' } catch { return '' } }
const write = (k: string, v: string) => { try { if (v) kvLocal.set(k, v); else kvLocal.remove(k) } catch { /* 저장 못 해도 글쓰기는 된다 */ } }
/** 별명·우리 회사는 이 기기에만 기억한다(서버 계정에 붙이지 않음). 웹·앱 커뮤니티가 같이 쓴다. */
export function useMask() {
  const [nick, setNick] = useState('')
  const [company, setCompany] = useState('')
  useEffect(() => { setNick(read(NICK) || randomNick()); setCompany(read(COMPANY)) }, [])
  const save = useCallback((n: string, c: string) => { write(NICK, n.trim()); write(COMPANY, c.trim()); setNick(n); setCompany(c.trim()) }, [])
  return { nick, company, save }
}
