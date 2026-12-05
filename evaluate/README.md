# Flagship evaluator

`evaluate(flag, user)` returns the disabled value, the value of the first matching rule, or the fallthrough value. The evaluator supports equality and suffix matching and uses the flag key and user ID to make percentage rollouts deterministic.

Run the evaluator tests with `pnpm test` from this directory.
