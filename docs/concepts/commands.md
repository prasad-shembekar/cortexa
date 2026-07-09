## Commands Used

$pnpm start:dev   - runs the http://localhost:3000, http://localhost:3000/api
$pnpm prisma studio - opens database UI
$pnpm lint - linting files
$pnpm build - builds productions
$pnpm test - runs tests

$netstat -ano | findstr :3000  - finding all the running threads
$taskkill /PID 24296 /F - killing process with process id

$tree generated /F - shows tree directory structure

- run SQL
  $docker exec -it information-os-postgres psql -U informationos -d information_os

pnpm prisma format
pnpm prisma validate
pnpm prisma generate

pnpm prisma migrate dev --name init_enterprise_schema
pnpm prisma studio

pnpm prisma db pull

pnpm add ulid bcrypt
pnpm add @nestjs/jwt @nestjs/passport passport passport-jwt
pnpm add -D @types/bcrypt @types/passport-jwt
