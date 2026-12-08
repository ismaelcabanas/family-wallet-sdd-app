import type { ExpenseNature } from "@/domain/movement/ExpenseNature";
import type { MovementType } from "@/domain/movement/MovementType";
import type { TagStatus } from "@/domain/tag/TagStatus";

export interface CreateMovementDTO {
  accountId: number;
  type: MovementType;
  date: string;
  note: string;
  amountCents: number;
  nature: ExpenseNature | null;
  tagId: number | null;
}

export interface UpdateMovementDTO {
  movementId: number;
  expectedAccountId: number;
  type: MovementType;
  date: string;
  note: string;
  amountCents: number;
  nature: ExpenseNature | null;
  tagId: number | null;
}

export interface MovementTagCategoryDTO {
  name: string;
  isDefault: boolean;
}

export interface MovementTagDTO {
  id: number;
  name: string;
  slug: string;
  status: TagStatus;
  category: MovementTagCategoryDTO | null;
}

export interface MovementDTO {
  id: number;
  accountId: number;
  type: MovementType;
  date: string;
  note: string;
  amountCents: number;
  nature: ExpenseNature | null;
  tag: MovementTagDTO | null;
}

export interface AccountDTO {
  id: number;
  name: string;
  type: "personal" | "shared";
  memberId: number | null;
  memberName: string | null;
}

export interface TagDTO {
  id: number;
  name: string;
  slug: string;
  categoryId: number;
  categoryName: string;
}

export interface TagBreakdownEntryDTO {
  tagId: number;
  tagName: string;
  amountCents: number;
}

export interface MonthlyClosureDTO {
  incomeTotalCents: number;
  expenseTotalCents: number;
  sharedExpenseCents: number;
  personalExpenseCents: number;
  monthBalanceCents: number;
  tagBreakdown: TagBreakdownEntryDTO[];
}

export interface MemberBreakdownEntryDTO {
  memberId: number | null;
  memberName: string | null;
  personalCents: number;
  sharedCents: number;
}

export interface GlobalMonthlySummaryDTO {
  incomeTotalCents: number;
  expenseTotalCents: number;
  sharedExpenseCents: number;
  personalExpenseCents: number;
  monthBalanceCents: number;
  tagBreakdown: TagBreakdownEntryDTO[];
  memberBreakdown: MemberBreakdownEntryDTO[];
}

export interface MemberIncomeRowDTO {
  memberId: number | null;
  memberName: string | null;
  monthlyIncomeCents: number[];
  totalCents: number;
  averageCents: number;
}

export interface MonthlyTotalsRowDTO {
  monthlyCents: number[];
  totalCents: number;
  averageCents: number;
}

export interface AccumulatedBalanceRowDTO {
  monthlyCents: number[];
  totalCents: number;
}

export interface AnnualTagRowDTO {
  tagId: number;
  tagName: string;
  monthlyCents: number[];
  totalCents: number;
  averageCents: number;
}

export interface AnnualIncomeStatementDTO {
  monthlySummaries: GlobalMonthlySummaryDTO[];
  memberIncomeRows: MemberIncomeRowDTO[];
  totalIncomeRow: MonthlyTotalsRowDTO;
  expenseRealRow: MonthlyTotalsRowDTO;
  noPersonalExpenseRow: MonthlyTotalsRowDTO;
  balanceRow: MonthlyTotalsRowDTO;
  accumulatedBalanceRow: AccumulatedBalanceRowDTO;
  tagRows: AnnualTagRowDTO[];
}

export interface CategoryExpenseRowDTO {
  categoryId: number;
  categoryName: string;
  monthlyAmountCents: number[];
  annualTotalCents: number;
  annualAverageCents: number;
}

export interface AnnualCategoryExpenseReportDTO {
  year: string;
  rows: CategoryExpenseRowDTO[];
  monthlyTotalCents: number[];
  monthlyPersonalTotalCents: number[];
  monthlyTotalAverageCents: number;
  personalTotalAverageCents: number;
}

export interface BulkRetagInputDTO {
  accountId: number;
  month: string;
  movementIds: number[];
  targetTagId: number;
}

export interface BulkRetagResultDTO {
  updatedCount: number;
  skippedCount: number;
}

export interface AnnualAccumulatedSavingsDTO {
  accumulatedCents: number;
}
