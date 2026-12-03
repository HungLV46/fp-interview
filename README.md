Acceptance checklist (to tick off when the exercise is finished)
Based on the brief, plus SWEBOK v4 (Requirements, Design, Construction and Testing areas).

1. The brief itself
   [ ] Search by name works with partial text
   [ ] Search returns name and address, plus the ID
   [ ] Get-by-ID returns name, address, amenities and coordinates
   [ ] Both endpoints reject calls without a valid token
   [ ] Everything is written in TypeScript
2. Performance
   [ ] I can explain why search stays fast at 100,000+ records
   [ ] I measured it, not only claimed it
   [ ] Results are capped, so no request returns everything
3. Reliability
   [ ] Bad input returns a clear 400
   [ ] Unknown ID returns a 404
   [ ] Missing or bad token returns a 401
   [ ] Errors share one consistent shape
   [ ] The server does not crash on strange input
4. Code quality (SWEBOK construction)
   [ ] Code is simple and readable, not clever
   [ ] Clear modules: routing, search logic and auth are separate
   [ ] Consistent naming
5. Verification
   [ ] Unit tests cover the search logic
   [ ] Integration tests cover the endpoints, including auth failures and edge cases
   [ ] All tests run with one command
6. Stretch goals I chose
   [ ] Each one is either done properly or deliberately skipped
7. Communication
   [ ] README states my assumptions
   [ ] README states my trade-offs
   [ ] README says what I would change for production

approach to problem-solving
your coding style
architectural decisions
production-readiness considerations

You have complete freedom to:

- Choose your preferred frameworks and libraries
- Structure your code however you see fit
- Add any additional tooling (linting, formatting, testing, etc.)
- Make architectural decisions based on your experience
- Be prepared to discuss why you made these choices in the follow-up interview.

When you're ready to submit:

- Ensure your code is well-structured and includes comments where helpful
- Include any additional setup instructions if needed
  Submit your solution by either:
- Sharing a link to a public GitHub repository, or
- Zipping up your project folder and emailing it back to us
