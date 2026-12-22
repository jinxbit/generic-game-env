// The DOM matchers (toBeInTheDocument, …), for the tests that render. Only the
// `dom` project in vite.config.ts loads this; pure tests don't pay for it.
import '@testing-library/jest-dom/vitest'
