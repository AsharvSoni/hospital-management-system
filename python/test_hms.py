# test_hms.py - Experiment 10: unit and integration tests
import unittest
from hms_modules import PharmacyService, BillingService, checkout_patient


class TestHMS(unittest.TestCase):
    def setUp(self):
        self.pharmacy = PharmacyService({"Amlodipine_5mg": [100, 6.0]})
        self.billing = BillingService()

    def test_unit_deduct_stock(self):
        self.assertEqual(self.pharmacy.deduct_stock("Amlodipine_5mg", 30), 180.0)
        self.assertEqual(self.pharmacy.inventory["Amlodipine_5mg"][0], 70)

    def test_unit_billing_discount(self):
        self.assertEqual(self.billing.calculate_total(500.0, 180.0, 10.0), 612.0)

    def test_unit_stock_underflow(self):
        with self.assertRaises(ValueError):
            self.pharmacy.deduct_stock("Amlodipine_5mg", 150)

    def test_integration_checkout(self):
        res = checkout_patient(self.pharmacy, self.billing, "Amlodipine_5mg", 30, 500.0)
        self.assertEqual(res["final_bill"], 680.0)
        self.assertEqual(self.pharmacy.inventory["Amlodipine_5mg"][0], 70)


if __name__ == "__main__":
    unittest.main(verbosity=2)
