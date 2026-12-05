import type { Product } from "./types";

/** ClearPath's currently offered terms (made up for the demo, internally consistent). */
export interface ProductTerms {
  name: string;
  aprMin: number;
  aprMax: number;
  notes: string;
}

export const PRODUCT_TERMS: Record<Product, ProductTerms> = {
  personal_loan: {
    name: "ClearPath Personal Loan",
    aprMin: 7.99,
    aprMax: 35.99,
    notes: "$2,000–$50,000, 24–72 months, fixed rate, subject to credit approval. Origination fee of 0%–8% is deducted from the loan amount. Checking your rate uses a soft credit inquiry and does not affect credit scores; applying does. Funds can arrive the next business day after approval.",
  },
  credit_card: {
    name: "ClearPath Rewards Card",
    aprMin: 21.24,
    aprMax: 29.99,
    notes: "Variable purchase APR. No annual fee. 3% cash back on up to $1,500 in purchases each quarter, then 1%.",
  },
  mortgage: {
    name: "ClearPath Mortgage Prequalification",
    aprMin: 5.75,
    aprMax: 8.5,
    notes: "Prequalification is not a loan approval or commitment to lend.",
  },
};
