import { base, nextApp } from '@frota/config/eslint';

export default [...base, ...nextApp('apps/web')];
