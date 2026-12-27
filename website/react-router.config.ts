import type { Config } from '@react-router/dev/config'
import { publicPaths } from './src/lib/public-paths'
export default { appDirectory: 'src', ssr: false, prerender: publicPaths } satisfies Config

