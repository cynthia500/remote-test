import csv
import io
import json
from backend.common import Problem
from backend.database import storage as store


class AuditMixin:
    def logs(self, opts, export):
        self.authorize("admin")
        kind = opts.get("type", ["all"])[0]
        query = opts.get("q", [""])[0].strip()
        if kind not in ("all", *store.TYPES) or len(query) > 128:
            raise Problem(400, "日志筛选条件无效。")
        clause, args = store.event_filter(kind, query)
        sql = "SELECT id,created_at,username,type,action,detail,trace FROM events" + clause + " ORDER BY id DESC"
        with store.connect() as db:
            if export:
                buffer = io.StringIO(newline="")
                writer = csv.writer(buffer)
                writer.writerow(["编号", "时间", "账号", "类别", "事件", "详情", "处理阶段", "已调用模型",
                                 "原始答复来源", "应答引擎", "原始命中", "用户可见命中", "回答策略", "同题编号"])
                for row in db.execute(sql, args):
                    trace = json.loads(row["trace"]) if row["trace"] else {}
                    cells = [*list(row)[:6], *(trace.get(k) for k in ("stage", "model_called", "producer", "engine", "raw_hit", "visible_hit", "strategy", "group_id"))]
                    writer.writerow(["'" + cell if isinstance(cell, str) and cell.lstrip().startswith(("=", "+", "-", "@")) else cell for cell in cells])
                self.response(200, buffer.getvalue().encode("utf-8-sig"), "text/csv; charset=utf-8",
                              {"Content-Disposition": 'attachment; filename="topic01-audit.csv"'})
                return
            try:
                page = int(opts.get("page", ["1"])[0])
                size = int(opts.get("page_size", ["20"])[0])
            except ValueError:
                raise Problem(400, "日志页码无效。") from None
            if not 1 <= page <= 10**8 or not 1 <= size <= 100:
                raise Problem(400, "日志页码或每页条数无效。")
            total = db.execute("SELECT COUNT(*) FROM events" + clause, args).fetchone()[0]
            rows = db.execute(sql + " LIMIT ? OFFSET ?", [*args, size, (page - 1) * size])
            items = [{**dict(row), "trace": json.loads(row["trace"]) if row["trace"] else None} for row in rows]
            payload = {"items": items, "total": total, "page": page, "page_size": size}
        self.send_json(payload)
