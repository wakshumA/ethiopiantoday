import type { Metadata } from 'next'
import BudgetPlanner from '@/components/BudgetPlanner'

export const metadata: Metadata = {
  title: 'Monthly Budget Planner - Ethiopia Today',
  description: 'Plan monthly income, expenses, and balances in Ethiopian Birr with a private budget saved in your browser.',
  alternates: { canonical: '/budget-planner' },
}

export default function BudgetPlannerPage() {
  return <BudgetPlanner />
}