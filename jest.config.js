/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Reanimated's own resolver swaps its native code for the JS version in tests.
  resolver: 'react-native-reanimated/jest/resolver.js',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testPathIgnorePatterns: ['/node_modules/', 'testDb.ts', 'cryptoStub.ts'],
};
