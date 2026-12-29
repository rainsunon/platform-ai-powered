"""Bounded, owner-partitioned Redis semantic cache for pure model tasks only."""

import hashlib
import json
import math
from typing import Any

from redis.asyncio import Redis
from redis.exceptions import RedisError


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def cosine(left: list[float], right: list[float]) -> float:
    if len(left) != len(right) or not left:
        return 0.0
    denominator = math.sqrt(sum(x*x for x in left) * sum(x*x for x in right))
    return sum(x*y for x, y in zip(left, right)) / denominator if denominator else 0.0


class SemanticCache:
    def __init__(self, redis: Redis, ttl: int, threshold: float) -> None:
        self.redis, self.ttl, self.threshold = redis, ttl, threshold

    async def exact(self, scope: str, key: str) -> dict | None:
        try:
            value = await self.redis.get(f"llm:{digest(scope)}:{key}")
            return json.loads(value) if value else None
        except (RedisError, ValueError):
            return None

    async def similar(self, scope: str, vector: list[float]) -> dict | None:
        try:
            keys = await self.redis.lrange(f"semantic:{digest(scope)}", 0, 63)
            if not keys:
                return None
            best, score = None, self.threshold
            for raw in await self.redis.mget(keys):
                if not raw:
                    continue
                entry = json.loads(raw)
                similarity = cosine(vector, entry["vector"])
                if similarity >= score:
                    best, score = entry["response"], similarity
            return best
        except (RedisError, ValueError, KeyError, TypeError):
            return None

    async def put(self, scope: str, key: str, vector: list[float], response: dict) -> None:
        try:
            semantic_key = f"semantic-entry:{digest(scope)}:{key}"
            async with self.redis.pipeline(transaction=True) as pipe:
                pipe.set(f"llm:{digest(scope)}:{key}", json.dumps(response), ex=self.ttl)
                pipe.set(semantic_key, json.dumps({"vector": vector, "response": response}), ex=self.ttl)
                pipe.lrem(f"semantic:{digest(scope)}", 0, semantic_key)
                pipe.lpush(f"semantic:{digest(scope)}", semantic_key)
                pipe.ltrim(f"semantic:{digest(scope)}", 0, 63)
                pipe.expire(f"semantic:{digest(scope)}", self.ttl)
                await pipe.execute()
        except RedisError:
            # Cache outages do not affect banking authorization or provider correctness.
            return
