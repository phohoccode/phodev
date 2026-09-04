# CodeMarket API Endpoints

Base path: `/api`

## Auth

| Method | Endpoint | Auth |
| --- | --- | --- |
| POST | `/auth/register` | Public |
| POST | `/auth/login` | Public |
| POST | `/auth/logout` | User |
| POST | `/auth/refresh` | Public |
| GET | `/auth/me` | User |
| PATCH | `/auth/change-password` | User |
| POST | `/auth/forgot-password` | Public |
| POST | `/auth/reset-password` | Public |

## Users / Roles

| Method | Endpoint | Auth |
| --- | --- | --- |
| GET | `/users/me` | User |
| PATCH | `/users/me` | User |
| GET | `/roles` | Admin |

## Categories

| Method | Endpoint | Auth |
| --- | --- | --- |
| GET | `/categories` | Public |
| GET | `/categories/:slug` | Public |
| POST | `/categories` | Admin |
| PATCH | `/categories/:id` | Admin |
| DELETE | `/categories/:id` | Admin |

## Products

| Method | Endpoint | Auth |
| --- | --- | --- |
| GET | `/products` | Public |
| GET | `/products/:slug` | Public |
| POST | `/products` | Seller/Admin |
| PATCH | `/products/:id` | Owner/Admin |
| DELETE | `/products/:id` | Owner/Admin |
| PATCH | `/products/:id/submit` | Owner/Admin |
| PATCH | `/products/:id/hide` | Owner/Admin |

## Product Images / Files

| Method | Endpoint | Auth |
| --- | --- | --- |
| POST | `/products/:id/images` | Owner/Admin |
| DELETE | `/products/:id/images/:imageId` | Owner/Admin |
| POST | `/products/:id/files` | Owner/Admin |
| DELETE | `/products/:id/files/:fileId` | Owner/Admin |

## Cart

| Method | Endpoint | Auth |
| --- | --- | --- |
| GET | `/cart` | User |
| POST | `/cart/items` | User |
| DELETE | `/cart/items/:itemId` | User |
| DELETE | `/cart` | User |

## Orders

| Method | Endpoint | Auth |
| --- | --- | --- |
| POST | `/orders` | User |
| GET | `/orders` | User |
| GET | `/orders/:id` | Owner/Admin |
| GET | `/orders/:id/items` | Owner/Admin |

## Payments

| Method | Endpoint | Auth |
| --- | --- | --- |
| POST | `/payments/mock` | User |
| GET | `/payments/:id` | Owner/Admin |
| GET | `/orders/:orderId/payments` | Owner/Admin |

## Downloads

| Method | Endpoint | Auth |
| --- | --- | --- |
| GET | `/downloads` | User |
| GET | `/downloads/page` | Buyer (legacy response with embedded versions; deprecated for new clients) |
| GET | `/downloads/summary/page` | Buyer |
| GET | `/downloads/products/:productId` | Buyer (legacy unbounded array; deprecated for new clients) |
| GET | `/downloads/products/:productId/page?cursor=&limit=10` | Buyer |
| GET | `/downloads/files/:productFileId` | Buyer |

## Reviews

| Method | Endpoint | Auth |
| --- | --- | --- |
| GET | `/products/:productId/reviews` | Public |
| POST | `/products/:productId/reviews` | Buyer |
| PATCH | `/reviews/:id` | Owner/Admin |
| DELETE | `/reviews/:id` | Owner/Admin |

## Seller

| Method | Endpoint | Auth |
| --- | --- | --- |
| GET | `/seller/profile` | Seller |
| PATCH | `/seller/profile` | Seller |
| GET | `/seller/products` | Seller |
| GET | `/seller/products/:id` | Owner Seller |
| GET | `/seller/products/:id/source` | Owner Seller |
| GET | `/seller/products/:id/source/download` | Owner Seller |
| GET | `/seller/products/:id/versions` | Owner Seller (legacy unbounded array; deprecated for new clients) |
| GET | `/seller/products/:id/versions/page?cursor=&limit=10` | Owner Seller |
| POST | `/seller/products/:id/versions` | Owner Seller |
| GET | `/seller/products/:id/versions/:versionId/download` | Owner Seller |
| POST | `/seller/products/:id/files` | Owner Seller (deprecated; returns 400) |
| GET | `/seller/orders` | Seller |
| GET | `/seller/revenue` | Seller |

## Admin

| Method | Endpoint | Auth |
| --- | --- | --- |
| GET | `/admin/users` | Admin |
| PATCH | `/admin/users/:id/status` | Admin |
| PATCH | `/admin/users/:id/role` | Admin |
| GET | `/admin/products` | Admin |
| GET | `/admin/products/:id/files` | Admin (legacy embedded versions; deprecated for new clients) |
| GET | `/admin/products/:id/files/current` | Admin |
| GET | `/admin/products/:id/versions?cursor=&limit=10` | Admin |
| PATCH | `/admin/products/:id/approve` | Admin |
| PATCH | `/admin/products/:id/reject` | Admin |
| PATCH | `/admin/products/:id/hide` | Admin |
| GET | `/admin/orders` | Admin |
| GET | `/admin/reviews` | Admin |
| PATCH | `/admin/reviews/:id/hide` | Admin |
| GET | `/admin/reports` | Admin |
| GET | `/admin/audit-logs` | Admin |

Download rule: immutable source versions are stored in private storage and must be streamed through backend download APIs after checking paid, non-refunded order ownership. A purchase snapshots the current version while the same entitlement can download retained, Admin-approved future versions. Newly submitted versions remain unavailable to Buyers until product approval publishes them.
