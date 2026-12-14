'use client'

import { useEffect, useState } from 'react'

type Entry = {
  id: string
  name: string
  planned: string
  actual: string
}

type MonthlyBudget = {
  income: Entry[]
  expenses: Entry[]
}

const STORAGE_KEY = 'ethiopia-today-budget-planner-v1'
const DEFAULT_CATEGORIES = ['Housing', 'Food', 'Transport', 'Utilities', 'Health', 'Savings', 'Investment', 'Other']

function currentMonth() {
  return new Date().toISOString().slice(0, 7)
}

function defaultEntry(id: string, name: string): Entry {
  return { id, name, planned: '', actual: '' }
}

function emptyBudget(): MonthlyBudget {
  return {
    income: [defaultEntry('income-primary', 'Primary income'), defaultEntry('income-other', 'Other income')],
    expenses: DEFAULT_CATEGORIES.map((category) => defaultEntry(`expense-${category.toLowerCase().replace(/ /g, '-')}`, category)),
  }
}

function readMonth(month: string): MonthlyBudget {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, MonthlyBudget>
    const budget = saved[month]
    if (budget && Array.isArray(budget.income) && Array.isArray(budget.expenses)) return budget
  } catch {
    // Start with a blank month if stored data is missing or malformed.
  }
  return emptyBudget()
}

function amount(value: string) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function entryAmount(entry: Entry) {
  return amount(entry.actual || entry.planned)
}

function formatEtb(value: number) {
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency: 'ETB',
    maximumFractionDigits: 2,
  }).format(value)
}

function newEntry(prefix: string): Entry {
  return defaultEntry(`${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, '')
}

function Summary({ label, value, detail, tone = 'default' }: { label: string; value: number; detail?: string; tone?: 'default' | 'positive' | 'negative' }) {
  const color = tone === 'positive'
    ? 'text-emerald-700 dark:text-emerald-400'
    : tone === 'negative'
      ? 'text-rose-700 dark:text-rose-400'
      : 'text-slate-900 dark:text-white'

  return (
    <div className="min-w-0 border-l-2 border-teal-500 pl-3 py-1">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-1 truncate text-base sm:text-lg font-semibold tabular-nums ${color}`}>{formatEtb(value)}</p>
      {detail && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{detail}</p>}
    </div>
  )
}

function EntryRows({
  title,
  entries,
  onChange,
  onAdd,
  onRemove,
  addLabel,
  showRemaining = false,
}: {
  title: string
  entries: Entry[]
  onChange: (id: string, field: keyof Omit<Entry, 'id'>, value: string) => void
  onAdd: () => void
  onRemove: (id: string) => void
  addLabel: string
  showRemaining?: boolean
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {showRemaining ? 'Planned and actual costs by category' : 'Expected and received amounts'}
          </p>
        </div>
        <button type="button" onClick={onAdd} className="shrink-0 rounded-md bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500">
          <span aria-hidden="true" className="mr-1">+</span>{addLabel}
        </button>
      </div>

      <div className="hidden overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 md:block">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead className="bg-slate-100/80 dark:bg-slate-800 text-left text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
            <tr>
              <th className="px-3 py-2.5">{showRemaining ? 'Expense' : 'Income source'}</th>
              <th className="px-3 py-2.5 text-right">Monthly amount (ETB)</th>
              <th className="w-16 px-3 py-2.5"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {entries.map((entry) => (
                <tr key={entry.id} className="bg-white dark:bg-slate-900/30">
                  <td className="px-3 py-2">
                    <input
                      aria-label={showRemaining ? 'Expense name' : 'Income source name'}
                      value={entry.name}
                      onChange={(event) => onChange(entry.id, 'name', event.target.value)}
                      placeholder={showRemaining ? 'Expense name' : 'Income source'}
                      className="w-full min-w-32 rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950/50 dark:text-white"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      aria-label={`Monthly amount ETB for ${entry.name || 'entry'}`}
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={entry.actual || entry.planned}
                      onChange={(event) => onChange(entry.id, 'actual', event.target.value)}
                      placeholder="0"
                      className="w-full rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-right tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950/50 dark:text-white"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button type="button" onClick={() => onRemove(entry.id)} aria-label={`Remove ${entry.name || 'entry'}`} title="Remove row" className="rounded px-2 py-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30 dark:hover:text-rose-400">
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 md:hidden">
        {entries.map((entry) => {
          return (
            <div key={entry.id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/40">
              <div className="flex items-center gap-2">
                <input
                  aria-label={showRemaining ? 'Expense name' : 'Income source name'}
                  value={entry.name}
                  onChange={(event) => onChange(entry.id, 'name', event.target.value)}
                  placeholder={showRemaining ? 'Expense name' : 'Income source'}
                  className="min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950/50 dark:text-white"
                />
                <button type="button" onClick={() => onRemove(entry.id)} aria-label={`Remove ${entry.name || 'entry'}`} className="shrink-0 rounded px-2 py-1.5 text-xs text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30 dark:hover:text-rose-400">
                  Remove
                </button>
              </div>
              <label className="flex items-center justify-between gap-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Monthly amount (ETB)</span>
                <input
                  aria-label={`Monthly amount ETB for ${entry.name || 'entry'}`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={entry.actual || entry.planned}
                  onChange={(event) => onChange(entry.id, 'actual', event.target.value)}
                  placeholder="0"
                  className="w-36 rounded-md border border-slate-300 bg-white px-2 py-2.5 text-right tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-600 dark:bg-slate-950/70 dark:text-white"
                />
              </label>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default function BudgetPlanner() {
  const [month, setMonth] = useState('')
  const [budget, setBudget] = useState<MonthlyBudget>(() => emptyBudget())
  const [ready, setReady] = useState(false)
  const [saved, setSaved] = useState(true)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const initialMonth = currentMonth()
      setMonth(initialMonth)
      setBudget(readMonth(initialMonth))
      setReady(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!ready || !month) return
    let timer: number
    try {
      const allMonths = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, MonthlyBudget>
      allMonths[month] = budget
      localStorage.setItem(STORAGE_KEY, JSON.stringify(allMonths))
      timer = window.setTimeout(() => setSaved(true), 0)
    } catch {
      timer = window.setTimeout(() => setSaved(false), 0)
    }
    return () => window.clearTimeout(timer)
  }, [budget, month, ready])

  const updateEntry = (list: 'income' | 'expenses', id: string, field: keyof Omit<Entry, 'id'>, value: string) => {
    setSaved(false)
    setBudget((current) => ({
      ...current,
      [list]: current[list].map((entry) => entry.id === id ? { ...entry, [field]: value } : entry),
    }))
  }

  const addEntry = (list: 'income' | 'expenses') => {
    setSaved(false)
    setBudget((current) => ({ ...current, [list]: [...current[list], newEntry(list)] }))
  }

  const removeEntry = (list: 'income' | 'expenses', id: string) => {
    setSaved(false)
    setBudget((current) => ({ ...current, [list]: current[list].filter((entry) => entry.id !== id) }))
  }

  const totalIncome = budget.income.reduce((total, entry) => total + entryAmount(entry), 0)
  const totalExpenses = budget.expenses.reduce((total, entry) => total + entryAmount(entry), 0)
  const incomeLessExpenses = totalIncome - totalExpenses

  const resetMonth = () => {
    if (!window.confirm('Clear this month’s budget? This only removes this month’s entries.')) return
    setSaved(false)
    setBudget(emptyBudget())
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-5 rounded-lg border border-teal-200/70 bg-gradient-to-br from-white via-cyan-50/70 to-emerald-50/50 p-5 shadow-sm dark:border-slate-700 dark:from-slate-800 dark:via-slate-800/90 dark:to-slate-900 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase text-teal-800 dark:text-teal-300">Personal finance</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">Monthly Budget Planner</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Give every birr a place in your monthly plan.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3 sm:justify-end">
          <label className="space-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>Budget month</span>
            <input
              type="month"
              value={month}
              onChange={(event) => {
                const nextMonth = event.target.value
                setSaved(false)
                setMonth(nextMonth)
                if (nextMonth) setBudget(readMonth(nextMonth))
              }}
              className="block rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <button type="button" onClick={resetMonth} className="rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            Reset month
          </button>
          <span className="flex items-center gap-1.5 pb-2 text-xs text-slate-500 dark:text-slate-400 sm:ml-1">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${saved ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {ready ? (saved ? 'Saved on this device' : 'Saving…') : 'Loading budget'}
          </span>
        </div>
      </header>

      <section aria-label="Monthly budget totals" className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/40">
          <Summary label="Total monthly income" value={totalIncome} />
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/40">
          <Summary label="Total monthly expenses" value={totalExpenses} />
        </div>
        <div className={`rounded-lg border p-4 ${incomeLessExpenses < 0 ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/20' : 'border-teal-200 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/20'}`}>
          <Summary label="Income less expenses" value={incomeLessExpenses} tone={incomeLessExpenses < 0 ? 'negative' : 'positive'} />
        </div>
      </section>

      <EntryRows
        title="Income"
        entries={budget.income}
        onChange={(id, field, value) => updateEntry('income', id, field, value)}
        onAdd={() => addEntry('income')}
        onRemove={(id) => removeEntry('income', id)}
        addLabel="Add income"
      />

      <EntryRows
        title="Expenses"
        entries={budget.expenses}
        onChange={(id, field, value) => updateEntry('expenses', id, field, value)}
        onAdd={() => addEntry('expenses')}
        onRemove={(id) => removeEntry('expenses', id)}
        addLabel="Add expense"
        showRemaining
      />

      <p className="border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Your budget is saved only in this browser on this device. It is not uploaded or synced.
      </p>
    </div>
  )
}