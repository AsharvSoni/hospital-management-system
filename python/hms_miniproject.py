# hms_miniproject.py - Experiment 14: end-to-end HMS outpatient prototype
class HMSPrototype:
    def __init__(self):
        self.patients, self.booked_slots = {}, set()
        self.inventory = {"Amlodipine_5mg": [100, 6.0], "Paracetamol": [200, 2.0]}
        self.token_counter = 1

    def register_patient(self, name, phone):
        uhid = f"HMS-2026-{1000 + len(self.patients) + 1}"
        self.patients[uhid] = {"name": name, "phone": phone}
        return uhid

    def book_opd(self, uhid, doctor, slot):
        if uhid not in self.patients or (doctor, slot) in self.booked_slots:
            raise ValueError("Invalid UHID or slot already booked")
        self.booked_slots.add((doctor, slot))
        token = self.token_counter
        self.token_counter += 1
        return {"uhid": uhid, "doctor": doctor, "slot": slot, "token": token}

    def dispense_and_bill(self, uhid, drug, qty, consult_fee=500.0):
        stock, price = self.inventory[drug]
        if qty > stock:
            raise ValueError("Insufficient pharmacy stock")
        self.inventory[drug][0] -= qty
        return {"uhid": uhid, "total": consult_fee + (qty * price)}


if __name__ == "__main__":
    hms = HMSPrototype()
    u = hms.register_patient("Rohan Verma", "9876543210")
    appt = hms.book_opd(u, "Dr. Ananya Sharma", "10:15 AM")
    bill = hms.dispense_and_bill(u, "Amlodipine_5mg", 30)
    print("UHID:", u, "| Token:", appt["token"], "| Bill: Rs.", bill["total"])
