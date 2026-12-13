-- Top 5 customers by revenue in 2026
select c.name, sum(o.total) as revenue
from customers c
join orders o on o.customer_id = c.id
where o.created_at >= date '2026-01-01'
group by c.name
order by revenue desc
limit 5;
