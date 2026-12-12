const app = require('./app');
const { findConfigProblems } = require('./src/utils/config');

const PORT = process.env.PORT || 3001;

if (require.main === module) {
  const problems = findConfigProblems(process.env);
  if (problems.length > 0) {
    problems.forEach((problem) => console.error(`Fatal: ${problem}`));
    process.exit(1);
  }
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
