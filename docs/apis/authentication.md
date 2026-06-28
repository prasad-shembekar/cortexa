# Authentication API

## Register

POST /api/auth/register

Request

- email
- password
- firstName
- lastName

Response

- id
- email

---

## Login

POST /api/auth/login

Request

- email
- password

Response

- accessToken
- refreshToken
- user

---

## Current User

GET /api/users/me

Authorization

Bearer Token

Response

Current authenticated user.
