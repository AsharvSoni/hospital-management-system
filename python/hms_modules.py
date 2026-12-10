# hms_modules.py - Experiment 10: Pharmacy and Billing modules
class PharmacyService:
    def __init__(self, inventory):
        self.inventory = inventory  # {drug: [stock, unit_price]}

    def deduct_stock(self, drug, qty):
        if drug not in self.inventory or qty <= 0:
            raise ValueError("Invalid drug or quantity")
        if self.inventory[drug][0] < qty:
            raise ValueError("Insufficient stock")
        self.inventory[drug][0] -= qty
        return qty * self.inventory[drug][1]


class BillingService:
    def calculate_total(self, consult_fee, med_cost, discount_pct=0.0):
        if consult_fee < 0 or med_cost < 0 or not (0 <= discount_pct <= 50):
            raise ValueError("Invalid billing parameters")
        return round((consult_fee + med_cost) * (1 - discount_pct / 100.0), 2)


def checkout_patient(pharmacy, billing, drug, qty, consult_fee, disc=0.0):
    med_cost = pharmacy.deduct_stock(drug, qty)
    total = billing.calculate_total(consult_fee, med_cost, disc)
    return {"medicine_cost": med_cost, "final_bill": total}
