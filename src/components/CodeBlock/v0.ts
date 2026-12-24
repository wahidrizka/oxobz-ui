/*
 * The questions the "Ask v0" and "Open in v0" buttons of a code block hand to
 * v0.app, word for word as in production (turbopack module 434039).
 */
const QUESTIONS = {
    explain: (code: string) => `
  Answer the following question or explain what the code does: ${code}

  In your response:
  1. If this is a question, provide a comprehensive and accurate answer
  2. If this is code, explain what it does, how it works, and its purpose
  3. Break down complex concepts into easy-to-understand explanations
  4. Provide context about when and why this approach would be used
  5. If applicable, explain the key concepts, patterns, or technologies involved
  6. Include any important considerations, limitations, or best practices related to the topic
  7. Use clear, beginner-friendly language while maintaining technical accuracy
  8. If relevant, mention common use cases or real-world applications
  9. DO NOT create examples or implementations - focus purely on explanation and understanding
  10. If there are multiple ways to interpret the question or code, address the most likely interpretations
  `,
    'build-minimal': (code: string) => `
  Create a minimal example app for this code: ${code} In your response:
  1. Keep the example simple and focused on demonstrating the core functionality of the code
  2. DO NOT include unnecessary features or complexity, aim to only showcase the essential parts
  3. Show the code in a way that is easy to understand and implement
  4. Provide clear and concise explanations for each part of the code
  `,
    'build-full': (code: string) => `
  Use the latest version of Next.js for this code: ${code}

  Create an example Next.js app using this code. In your response:
  1. Specify the type of app (e.g., blog, e-commerce, dashboard)
  2. Implement the latest Next.js version best practices including:
    - App Router
    - Server Components for improved performance
    - API Routes if needed for backend functionality
    - Proper use of Client and Server components
  3. Explain key considerations for:
    - Performance optimization (e.g., image optimization, code splitting)
    - Security best practices (e.g., input validation, CSRF protection)
    - SEO optimization
  4. Provide a modular structure for the app, including:
    - Folder structure following latest Next.js version conventions
    - Component organization
    - State management approach (if applicable)
  5. Include responsive design considerations using Tailwind CSS if applicable to the app type and ${code}
  6. Demonstrate proper error handling and loading states
  7. Teach how to implement this from scratch in a Next.js project
  8. Create a demo to walk through the implementation
  9. Provide step-by-step instructions and explanations suitable for a beginner, including:
      - Detailed project setup
      - In-depth file structure explanation
      - Comprehensive code breakdown and implementation steps
      - Any necessary configuration with explanations of each setting
  10. Include common pitfalls and how to avoid them
  11. Suggest resources for further learning on each major concept introduced
  `,
};

/**
 * Link that opens v0 with one of the questions. Encoded, which production's is
 * not: there a `#` or `&` in the code cuts the question short.
 */
export function v0Url(question: keyof typeof QUESTIONS, code: string): string {
    return `https://v0.app/chat?q=${encodeURIComponent(QUESTIONS[question](code))}`;
}
